// Saves the open template to the report server (PUT /v2/reports/{id}/edit,
// saveServerTemplate) without sending it on every change:
// - schedule(): TEMPLATE_SAVE_DELAY_MS after the last change, so a burst of
//   changes is one request
// - flush(): at once (leaving the template, closing or hiding the tab, Ctrl+S)
// - never two at once: a change made while one is on its way is sent after
//   it (only the newest), and nothing is sent when it is what was sent last
// - never cancelled (no "(canceled)" request): a newer save simply follows
// - quiet for what the designer does by itself (a new template taking the
//   Default Settings, the syncs after opening, a library loaded)
// No save status is shown (the user's rule 2026-12-04: no badge, like Google
// Docs-style apps); files store saveStatus is only kept for the code. A
// failure is written to the console with the server's reason (Ctrl+S and
// Preview PDF still tell the user) and is tried again with the next change
// or Ctrl+S, never by itself (a failing request used to be sent again and
// again until the tab crashed). Until the server has them, the changes
// are also in the browser's working copy of the open template
// (utils/workingCopy.ts, written by PDFDesigner.vue), so a refresh or a
// closed tab brings them back.
import { useI18n } from "vue-i18n";
import { useFilesStore } from "@/stores/files";
import { saveServerTemplate } from "@/queries/reportCatalogQueries";
import { fetchEntityMetadata } from "@/queries/dataSourceQueries";
import { reportServerErrorText } from "@/services/helpers/reportCatalogMappers";
import { toEditTemplateRegions, toTemplateContentBase64 } from "@/services/helpers/templateContentHelpers";
import { SHOW_DEVELOPER_TOOLS } from "@/config/appEnvironment";
import { TEMPLATE_REPORT_SETUP, TEMPLATE_SAVE_DELAY_MS } from "@/constants/reportCatalogConstants";

// What is saved: the template's row id, its name and its JRXML
export interface TemplateSaveSnapshot {
  id: string;
  name: string;
  jrxml: string;
}

const keyOf = (snapshot: TemplateSaveSnapshot) => `${snapshot.id}\u0000${snapshot.name}\u0000${snapshot.jrxml}`;

export function useServerTemplateSave(options: {
  // The open template as it is now, or null when it isn't to be saved (not on
  // the server, a default template, unchanged since it opened, still opening)
  snapshot: () => TemplateSaveSnapshot | null;
  // The server has it (the browser's copy can go)
  onSaved?: (snapshot: TemplateSaveSnapshot) => void;
  // Why the open template counts as changed (developers' console only)
  reason?: () => string;
}) {
  const { t } = useI18n();
  const filesStore = useFilesStore();

  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<boolean> | null = null;
  // Asked for while one was on its way (only the newest is kept)
  let queued: TemplateSaveSnapshot | null = null;
  // Whether the one on its way / the queued one is quiet (no "Saving…")
  let sendingQuiet = false;
  let queuedQuiet = true;
  // A change the user made is waiting for the pause (the badge says Saving…);
  // writes the designer makes by itself meanwhile don't make it quiet
  let pendingByUser = false;
  // What the server has: the last one sent successfully
  // (and, right after opening, every form the server's content is known in:
  // as it came, and as the designer wrote it on opening)
  let serverHas = new Set<string>();
  // The last one the server refused: never sent again by itself (that looped
  // when the edit request kept failing); only a new change or the user asking
  // (Ctrl+S, the badge) sends it again
  let lastFailed = "";
  // A failure is told once, until a save works again
  let failureShown = false;
  // The one on its way (a write of the same version waits for it instead of
  // showing "Saving…" and sending it again)
  let sendingKey = "";
  // A quiet save (a new template taking the Default Settings) is on its way,
  // or ended less than QUIET_AFTER_MS ago: the writes that follow it by
  // themselves (syncs after opening) are saved quietly too
  let quietSaving = false;
  let quietUntil = 0;
  const QUIET_AFTER_MS = 1500;
  const inQuietTime = () => quietSaving || Date.now() < quietUntil;

  function clearTimer(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  // "Saving…" only while a save the user caused is waiting or on its way
  function settleStatus(): void {
    const busy = (inFlight && !sendingQuiet) || (timer && pendingByUser) || (queued && !queuedQuiet);
    if (busy) filesStore.saveStatus = "saving";
    else if (filesStore.saveStatus === "saving") filesStore.saveStatus = "saved";
  }

  // Worth sending: not what the server has, not what it just refused
  const isNew = (key: string) => !serverHas.has(key) && key !== lastFailed && key !== sendingKey;

  // `quiet`: the badge keeps showing Saved meanwhile (a new template taking
  // the user's Default Settings right after it was created: nothing the user
  // changed); a failure is still shown
  function send(snapshot: TemplateSaveSnapshot, quiet = false): Promise<boolean> {
    const key = keyOf(snapshot);
    sendingKey = key;
    sendingQuiet = quiet;
    if (quiet) quietSaving = true;
    // Developers (localhost and the dev server): the JRXML being saved, as
    // text, before it is sent as base64 (the opening side logs what it read)
    if (SHOW_DEVELOPER_TOOLS) {
      console.groupCollapsed(
        `[Template save] ${snapshot.name} (${snapshot.jrxml.length} characters) — because: ${options.reason?.() ?? "?"}`,
      );
      console.log(snapshot.jrxml);
      console.groupEnd();
    }
    const done = (async () => {
      try {
        // Which collections the project record has (cached; without it only
        // the project's own lists can be regions, the save still goes)
        const entities = await fetchEntityMetadata().catch(() => []);
        await saveServerTemplate(snapshot.id, {
          // What kind of report it is: the server rebuilds the report's bands
          // from the regions with it
          ...TEMPLATE_REPORT_SETUP,
          name: snapshot.name,
          code: snapshot.name,
          // The project attributes its linked details read, then one region
          // per collection a table shows (the bands' fetch plans)
          regions: toEditTemplateRegions(snapshot.jrxml, entities),
          // The server takes the JRXML as base64 (its UTF-8 bytes)
          templateContent: toTemplateContentBase64(snapshot.jrxml),
        });
        serverHas = new Set([key]);
        lastFailed = "";
        failureShown = false;
        options.onSaved?.(snapshot);
        return true;
      } catch (error) {
        lastFailed = key;
        if (!failureShown) {
          failureShown = true;
          const reason = await reportServerErrorText(error, t("reportCatalog.errors.server"));
          console.error(`[Template save] ${snapshot.name} was not saved: ${reason}`, error);
        }
        return false;
      } finally {
        // The next one waiting goes only when it is something new
        inFlight = null;
        sendingKey = "";
        sendingQuiet = false;
        if (quiet) {
          quietSaving = false;
          quietUntil = Date.now() + QUIET_AFTER_MS;
        }
        const next = queued;
        const nextQuiet = queuedQuiet;
        queued = null;
        queuedQuiet = true;
        if (next && isNew(keyOf(next))) void send(next, nextQuiet);
      }
    })();
    inFlight = done;
    // (a quiet one leaves the badge as it is, a failure aside)
    settleStatus();
    void done.then((ok) => {
      if (inFlight) return;
      if (!ok) {
        filesStore.saveStatus = "error";
        return;
      }
      if (filesStore.saveStatus === "error") filesStore.saveStatus = "saved";
      settleStatus();
    });
    return done;
  }

  // Waits until nothing is on its way (a queued save follows the current one);
  // true when the last one sent worked
  async function settled(): Promise<boolean> {
    let ok = true;
    while (inFlight) ok = await inFlight;
    return ok;
  }

  // Saves now (when there is something new); true when the server has it.
  // `userAsked` (Ctrl+S, the badge): sent even when the server refused this
  // very version before, and a failure is told again
  function flush(userAsked = false, quiet = false): Promise<boolean> {
    clearTimer();
    // A change of the user's was waiting: this save is theirs
    const userWaiting = pendingByUser;
    pendingByUser = false;
    if (userAsked) {
      failureShown = false;
      lastFailed = "";
    }
    const snapshot = options.snapshot();
    const key = snapshot ? keyOf(snapshot) : "";
    if (!snapshot || !isNew(key)) {
      // Nothing new: wait for one on its way, else answer from what is known
      if (inFlight) return settled();
      if (snapshot && key === lastFailed) {
        filesStore.saveStatus = "error";
        return Promise.resolve(false);
      }
      if (filesStore.saveStatus !== "error" || !snapshot) settleStatus();
      return Promise.resolve(filesStore.saveStatus !== "error");
    }
    // Quiet unless asked by the user (Ctrl+S…) or one of their changes waits
    const quietNow = (quiet || inQuietTime()) && !userWaiting && !userAsked;
    if (inFlight) {
      queued = snapshot;
      queuedQuiet = queuedQuiet && quietNow;
      settleStatus();
      return settled();
    }
    return send(snapshot, quietNow);
  }

  // Saves once the changes pause. `quiet`: a write the designer made by
  // itself, not a change of the user's (saved without "Saving…")
  function schedule(quiet = false): void {
    const snapshot = options.snapshot();
    if (!snapshot) {
      settleStatus();
      return;
    }
    // A write that changed nothing (or the version just refused): no wait, no "Saving…"
    if (!isNew(keyOf(snapshot)) && !timer) return;
    clearTimer();
    if (!quiet) pendingByUser = true;
    timer = setTimeout(() => {
      timer = null;
      void flush(false, true);
    }, TEMPLATE_SAVE_DELAY_MS);
    settleStatus();
  }

  // Something not on the server yet (waiting, on its way or failed)
  function hasUnsaved(): boolean {
    if (timer || inFlight || queued) return true;
    const snapshot = options.snapshot();
    return !!snapshot && !serverHas.has(keyOf(snapshot));
  }

  // Another template opened: what it has on the server is what it opened with
  function startTemplate(): void {
    clearTimer();
    pendingByUser = false;
    quietUntil = 0;
    serverHas = new Set();
    lastFailed = "";
    failureShown = false;
    if (!inFlight) filesStore.saveStatus = "saved";
  }

  // The template as it just opened is what the server has: a write that only
  // repeats it (the syncs after opening) sends nothing
  function markServerHas(...snapshots: TemplateSaveSnapshot[]): void {
    for (const snapshot of snapshots) serverHas.add(keyOf(snapshot));
  }

  // Whether the server is known to hold this version
  function serverHasContent(snapshot: TemplateSaveSnapshot): boolean {
    return serverHas.has(keyOf(snapshot));
  }

  return { schedule, flush, hasUnsaved, startTemplate, markServerHas, serverHasContent };
}
