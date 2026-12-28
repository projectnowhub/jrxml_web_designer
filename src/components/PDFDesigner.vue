<template>
  <div class="pdf-designer" :class="{ 'is-read-only': readOnlyTemplate, 'is-template-busy': templateBusy }">
    <!-- Header: as the window narrows, labels turn into icons, then the less
         used tools move into the More menu (headerTier) -->
    <div ref="headerRef" class="designer-header" :class="`tier-${headerTier}`">
      <div class="header-left header-workflow">
        <!-- 1. Logo: back to the Templates page -->
        <RouterLink
          v-if="headerTier < 6"
          :to="{ name: 'home' }"
          class="brand-wrap"
          :title="t('header.reportsHome')"
          :aria-label="t('header.reportsHome')"
        >
          <!-- Only the logo (the app's name is not repeated) -->
          <div class="brand-img">
            <img src="/assets/cdp-logo.png" alt="ProjectNow CDP" />
          </div>
        </RouterLink>

        <!-- ☰: only when the window is too narrow for every tool; it holds
             just the hidden ones, grouped (Edit, Pages, View, Export) -->
        <HeaderMoreMenu
          v-if="headerTier >= 3"
          :sections="{
            undoRedo: headerTier >= 5,
            edit: headerTier >= 4,
            view: true,
            download: SHOW_DOWNLOAD_JRXML && SHOW_DEVELOPER_TOOLS && headerTier >= 4,
          }"
          :zoom-level="zoomLevel"
          :paper-width="reportProperties.pageWidth"
          :paper-height="reportProperties.pageHeight"
          :show-bottom-panel="showBottomPanel"
          :has-cover="!!reportProperties.coverPage"
          :has-last="!!reportProperties.lastPage"
          :can-undo="reportStore.canUndo"
          :can-redo="reportStore.canRedo"
          @undo="undo"
          @redo="redo"
          @add-page="addNewPage()"
          @add-cover="handlePageAction('addCover', 0)"
          @add-contents="handlePageAction('addContents', 0)"
          @add-last="handlePageAction('addLast', 0)"
          @toggle-bottom-panel="toggleBottomPanel"
          @download="downloadJRXML"
          @update:zoom-level="setZoomLevel($event)"
        />

        <!-- 2. File Name (Inline Editable Google Docs Style) & Auto-save Status -->
        <div class="document-title-wrap">
          <!-- As wide as the name (Google Docs style): a hidden copy of it
               sizes the field, which gives way first when the header is full -->
          <!-- While the template is read or made on the server: a pulsing bar,
               like the project picker's, instead of a name to edit -->
          <div v-if="templateBusy" class="document-title-loading" role="status">
            <SkeletonBlock width="150px" height="12px" />
            <span class="sr-only">{{ t("editorHeader.loadingTemplate") }}</span>
          </div>
          <div v-else class="document-title-field" :data-value="headerFileName || t('editorHeader.untitledReport')">
            <input
              v-model="headerFileName"
              class="document-title-input"
              :readonly="editLocked"
              @input="limitHeaderTitle"
              data-hint="reportName"
              size="1"
              @focus="isTitleEditing = true"
              @blur="handleHeaderTitleCommit"
              @keydown.enter.prevent="onTitleEnter"
              :placeholder="t('editorHeader.untitledReport')"
              :title="t('editorHeader.renameReport')"
            />
          </div>
        </div>
      </div>

      <!-- The tools: one light grey oval in the middle of the header (like
           the home page's search box), every button a frameless oval inside
           it. Moves aside when a long name or a narrow window needs the room -->
      <div class="header-toolbar">
        <!-- 4. File: Make a copy of the user's own template (everyone); New /
             Open and a .jrxml from the computer for developers only. A
             default template's Duplicate is in its bar above the page -->
        <FileManager
          v-if="showFileMenu"
          ref="fileManagerRef"
          data-hint="file"
          :compact="headerTier >= 3"
          :developer="SHOW_DEVELOPER_TOOLS"
          :can-copy="canCopyTemplate"
          @create-new-file="createNewFile"
          @open-jrxml="openJrxmlFile"
          @duplicate-template="askDuplicateFromList"
          @copy-open-template="askDuplicateOpenTemplate"
        />

        <!-- 5. Undo / Redo -->
        <template v-if="headerTier < 5">
          <span v-if="showFileMenu" class="toolbar-divider"></span>
          <div class="header-undo-redo" :inert="editLocked">
            <!-- Greyed out when there is nothing to undo / redo (kept clickable
                 so its tooltip still says why) -->
            <n-button
              data-hint="undo"
              @click="undo"
              type="default"
              quaternary
              circle
              :class="{ 'is-unavailable': !reportStore.canUndo }"
              :aria-disabled="!reportStore.canUndo"
              :title="reportStore.canUndo ? t('actions.undo') + ' (Ctrl+Z)' : t('actions.nothingToUndo')"
            >
              <Undo2 :size="16" :stroke-width="2" aria-hidden="true" />
            </n-button>
            <n-button
              data-hint="redo"
              @click="redo"
              type="default"
              quaternary
              circle
              :class="{ 'is-unavailable': !reportStore.canRedo }"
              :aria-disabled="!reportStore.canRedo"
              :title="reportStore.canRedo ? t('actions.redo') + ' (Ctrl+Y)' : t('actions.nothingToRedo')"
            >
              <Redo2 :size="16" :stroke-width="2" aria-hidden="true" />
            </n-button>
            <!-- Clear all elements: asks first, one undo step; pages stay -->
            <n-button
              data-hint="clearAll"
              class="header-clear-all"
              @click="clearAllElements"
              type="default"
              quaternary
              circle
              :class="{ 'is-unavailable': !hasClearableElements }"
              :aria-disabled="!hasClearableElements"
              :title="hasClearableElements ? t('editor.clearAll.button') : t('editor.clearAll.nothing')"
            >
              <Eraser :size="16" :stroke-width="2" aria-hidden="true" />
            </n-button>
          </div>
        </template>

        <!-- 6. Add Page (copy, paste and delete: the right-click menu and the keys) -->
        <template v-if="headerTier < 4">
          <span class="toolbar-divider"></span>
          <div class="header-toolbar-ops" :inert="editLocked">
            <AddPageMenu
              data-help="add-page"
              data-hint="addPage"
              :has-cover="!!reportProperties.coverPage"
              :has-contents="!!reportProperties.contentsPages"
              :has-last="!!reportProperties.lastPage"
              :show-label="headerTier < 3"
              @add-page="addNewPage()"
              @add-cover="handlePageAction('addCover', 0)"
              @add-contents="handlePageAction('addContents', 0)"
              @add-last="handlePageAction('addLast', 0)"
            />
          </div>
        </template>

        <template v-if="headerTier < 3">
          <span class="toolbar-divider"></span>

          <!-- 7. Zoom controls -->
          <ZoomControls
            data-hint="zoom"
            :zoom-level="zoomLevel"
            :paper-width="reportProperties.pageWidth"
            :paper-height="reportProperties.pageHeight"
            @update:zoomLevel="setZoomLevel($event)"
          />

          <span class="toolbar-divider"></span>

          <!-- 9. Snap & grid (dropdown) -->
          <SnapMenu data-hint="snap" :compact="headerTier >= 2" />

          <span v-if="SHOW_DEVELOPER_TOOLS" class="toolbar-divider"></span>

          <!-- 8. The bottom panel (developers only: JRXML Content, Report Bands,
               the settings JSONs). Default Settings have their own page (account menu) -->
          <button
            v-if="SHOW_DEVELOPER_TOOLS"
            type="button"
            class="toolbar-btn developer-panel-btn"
            :class="{ 'is-open': showBottomPanel }"
            data-hint="bottomPanel"
            :aria-pressed="showBottomPanel"
            :aria-label="showBottomPanel ? t('actions.hideBottomPanel') : t('actions.showBottomPanel')"
            :title="showBottomPanel ? t('actions.hideBottomPanel') : t('actions.showBottomPanel')"
            @click="toggleBottomPanel"
          >
            <component :is="showBottomPanel ? PanelBottomClose : PanelBottom" :size="16" :stroke-width="2" aria-hidden="true" />
          </button>
        </template>
      </div>

      <div class="header-actions">
        <!-- 10. Help: the tour, the Quick guide, shortcuts, the AI assistant -->
        <HelpMenu context="designer" :show-label="headerTier < 2" />

        <!-- 11. Download JRXML (developers only) / Preview PDF -->
        <button
          v-if="SHOW_DOWNLOAD_JRXML && SHOW_DEVELOPER_TOOLS && headerTier < 4"
          type="button"
          class="header-btn header-btn-secondary"
          data-hint="download"
          :class="{ 'is-icon': headerTier >= 1 }"
          :title="t('actions.downloadJRXML')"
          :aria-label="t('actions.downloadJRXML')"
          @click="downloadJRXML"
        >
          <Download :size="16" :stroke-width="2" aria-hidden="true" />
          <span v-if="headerTier < 1">{{ t("actions.downloadJRXML") }}</span>
        </button>
                  <span class="toolbar-divider"></span>

        <button
          type="button"
          class="header-btn header-btn-primary"
          data-help="preview"
          data-hint="preview"
          :class="{ 'is-icon': headerTier >= 5 }"
          :title="t('actions.previewPDF')"
          :aria-label="t('actions.previewPDF')"
          @click="openPdfPreview"
        >
          <Eye :size="16" :stroke-width="2" aria-hidden="true" />
          <span v-if="headerTier < 5">{{ t("actions.previewPDF") }}</span>
        </button>

        <span class="toolbar-divider"></span>

        <!-- 12. Account menu (language, sign out; the profile is edited in the CDP app) -->
        <AccountMenu data-help="account" />
      </div>
    </div>

    <!-- Coordinate display element -->
    <div v-if="dragCoordinates.visible" class="coordinates-display">
      {{
        t("designer.coordinates", {
          bandName: dragCoordinates.bandName,
          x: dragCoordinates.x,
          y: dragCoordinates.y,
        })
      }}
    </div>

    <!-- Band height adjustment tooltip -->
    <div v-if="resizingBandInfo.visible" class="band-height-display">
      {{
        t("editorHeader.bandHeight", {
          bandName: resizingBandInfo.bandName,
          height: resizingBandInfo.height,
        })
      }}
    </div>

    <div class="designer-layout">
      <!-- Left-side element library -->
      <Transition name="side-panel-left">
      <ResizablePanel
        v-show="showLeftPanel"
        position="left"
        data-help="library"
        :initial-size="leftPanelWidth"
        :min-size="PANEL_CONSTANTS.LEFT_PANEL_MIN_WIDTH"
        :max-size="PANEL_CONSTANTS.LEFT_PANEL_MAX_WIDTH"
        :max-window-share="PANEL_CONSTANTS.LEFT_PANEL_WINDOW_SHARE"
        :collapsible="true"
        @size-change="handleLeftPanelSizeChange"
        @collapse-change="leftPanelCollapsed = $event; glideCanvas()"
        :title="t('elementLibrary.title')"
      >
        <template #default="{ toggleCollapse }">
        <ElementLibrary
          class="read-only-lockable"
          :inert="editLocked"
          :elements="elements"
          @drag-start="handleDragStart"
          @add-element="handleElementDoubleClick"
          @insert-page-number="addPageNumber"
          @insert-chart="addChart"
          @add-chart-from-source="addChartFromSource"
          @insert-barcode="addBarcode"
          @insert-table="addTable"
          @insert-image="openImageTileChooser"
          @edit-existing="selectExistingSingleton"
          @remove-existing="removeExistingSingleton"
          @add-field="handleAddField"
          @edit-field="handleEditField"
          @delete-field="handleDeleteField"
          @add-parameter="handleAddParameter"
          @edit-parameter="handleEditParameter"
          @delete-parameter="handleDeleteParameter"
          @add-variable="handleAddVariable"
          @edit-variable="handleEditVariable"
          @delete-variable="handleDeleteVariable"
        >
          <template #header-actions>
            <PanelToggleButton side="left" :collapsed="false" @toggle="toggleCollapse" />
          </template>
        </ElementLibrary>
        </template>
      </ResizablePanel>
      </Transition>

      <!-- Center design area -->
      <div
        ref="designAreaRef"
        class="design-area-wrapper"
        style="position: relative; flex: 1; overflow: hidden; min-width: 0; display: flex; flex-direction: column;"
      >
        <!-- A server template is being fetched (/designer/<id>) or made (Create template) -->
        <div v-if="openingDefaultTemplate || creatingTemplate" class="opening-template" role="status" aria-live="polite">
          <div class="opening-template-page" aria-hidden="true">
            <SkeletonBlock width="55%" height="14px" />
            <SkeletonBlock width="35%" height="9px" />
            <SkeletonBlock height="70px" radius="8px" />
            <SkeletonBlock width="80%" height="9px" />
            <SkeletonBlock width="65%" height="9px" />
          </div>
          <span>{{ t(creatingTemplate ? "reportCatalog.create.creating" : "reportCatalog.defaultTemplates.opening") }}</span>
        </div>
        <!-- A server template being looked at: it stays as it is; Duplicate
             (asked first) has the server copy it into Templates -->
        <div v-if="viewingDefaultTemplate" class="default-template-bar" role="status">
          <Lock :size="15" :stroke-width="2.25" aria-hidden="true" />
          <span>
            <strong>{{ t(`${openedTemplateTexts}.barTitle`, { name: openedDefaultTemplate?.name }) }}</strong>
            {{ t(`${openedTemplateTexts}.barText`) }}
          </span>
          <button type="button" class="default-template-copy" @click="askDuplicateOpenTemplate">
            <Copy :size="14" :stroke-width="2.25" aria-hidden="true" />
            {{ t("home.menu.duplicate") }}
          </button>
        </div>
        <!-- On the body (the canvas area moves with a transform); keys typed in
             it never reach the designer's shortcuts -->
        <Teleport to="body">
          <div @keydown.stop>
            <ConfirmModal
              v-model:visible="copyDialogOpen"
              :title="t('reportCatalog.copy.title')"
              :message="t('reportCatalog.copy.message', { name: copyTarget?.name })"
              :confirm-text="t('home.menu.duplicate')"
              @confirm="duplicateTemplate"
            />
            <!-- The copy is made: open it now, or stay on the default -->
            <ConfirmModal
              v-model:visible="openCopyDialog"
              :title="t('reportCatalog.copy.openTitle')"
              :message="t('reportCatalog.copy.openMessage', { name: madeCopy?.name })"
              :confirm-text="t('reportCatalog.copy.openConfirm')"
              :cancel-text="t('reportCatalog.copy.openCancel')"
              @confirm="madeCopy && router.push({ name: 'designer', params: { id: madeCopy.id } })"
            />
          </div>
        </Teleport>
        <!-- The first time something is selected: how to work with it (Help) -->
        <FirstTimeTip />
        <!-- Help window (a popup the user drags anywhere): help for the selected
             item, the step-by-step guides, every element. Minimized, its tab
             sits on the Properties panel's edge (or in its collapsed rail). -->
        <HelpPanel @ask-ai="openAIAssistant" />
        <HelpDockTab v-if="!rightPanelCollapsed || !showRightPanel" />
        <MultiSelectToolbar
          :visible="selectedElements.length > 1"
          :count="selectedElements.length"
          @align="handleMultiAlign"
          @distribute="handleMultiDistribute"
          @resize="handleMultiResize"
        />
        <AlignmentGuides
          :guides="
            activeAlignmentGuides.map((g) => ({
              id: g.id,
              type: g.type,
              position: g.position,
              label: g.label,
              active: g.active,
            }))
          "
          :zoom-level="zoomLevel"
        />
        <DesignerCanvas
          ref="designerCanvasRef"
          :highlighted-band-index="highlightedBandIndex"
          :drop-target-blocked="dropTargetBlocked"
          :background-drop-target="backgroundDropTarget"
          :is-dragging-or-resizing="isDraggingOrResizing"
          :drag-source-page="draggingInfo?.sourcePageIndex ?? null"
          :horizontal-ruler-ticks="horizontalRulerTicks"
          :horizontal-ruler-labels="horizontalRulerLabels"
          :vertical-ruler-ticks="verticalRulerTicks"
          :vertical-ruler-labels="verticalRulerLabels"
          :out-of-bounds-elements="outOfBoundsElements"
          :ui-constants="UI_CONSTANTS"
          @set-design-area-focused="setDesignAreaFocused"
          @select-band="selectBand"
          @select-element="selectElement"
          @start-dragging="startDragging"
          @start-resizing-element="startResizingElement"
          @auto-fit-height="autoFitElementHeight"
          @start-editing="startEditing"
          @finish-editing="finishEditing"
          @cancel-editing="cancelEditing"
          @handle-drop="handleDrop"
          @handle-drag-over="handleDragOver"
          @handle-drag-leave="handleDragLeave"
          @start-resizing-band="startResizingBand"
          @zoom-change="handleZoomChange"
          @check-fields="handleCheckFields"
          @contextmenu="handleElementContextMenu"
          @canvas-contextmenu="handleCanvasContextMenu"
          @reset-zoom="resetZoom"
          @update:enable-snap-to-grid="enableSnapToGrid = $event"
          @update:enable-snap-to-alignment="enableSnapToAlignment = $event"
          @update:show-grid="showGrid = $event"
          @add-page="addNewPage"
          @delete-page="deletePage"
          @page-action="handlePageAction"
          @rotate="handleElementRotate"
        />
      </div>

      <!-- Right-side properties panel -->
      <Transition name="side-panel-right">
      <ResizablePanel
        v-show="showRightPanel"
        ref="rightPanelRef"
        position="right"
        data-help="side-panel"
        :initial-size="propertyPanelWidth"
        :min-size="PANEL_CONSTANTS.PROPERTY_PANEL_MIN_WIDTH"
        :max-size="PANEL_CONSTANTS.PROPERTY_PANEL_MAX_WIDTH"
        :max-window-share="PANEL_CONSTANTS.PROPERTY_PANEL_WINDOW_SHARE"
        :collapsible="true"
        @size-change="handlePropertyPanelSizeChange"
        @collapse-change="rightPanelCollapsed = $event; glideCanvas()"
        :title="rightPanelTab === 'ai' ? t('ai.title') : t('properties.title')"
      >
        <template #rail>
          <HelpDockTab in-rail />
        </template>
        <template #default="{ toggleCollapse }">
        <!-- Right panel tabs -->
        <div class="right-panel-tabs">
          <PanelTabs
            :model-value="rightPanelTab"
            :tabs="rightPanelTabs"
            @update:model-value="rightPanelTab = $event"
          />
          <button
            v-if="rightPanelTab === 'ai'"
            type="button"
            class="right-panel-settings-btn"
            :title="t('ai.configure')"
            :aria-label="t('ai.configure')"
            @click="toggleAISettings"
          >
            <Settings :size="15" :stroke-width="2" aria-hidden="true" />
          </button>
          <PanelToggleButton side="right" :collapsed="false" @toggle="toggleCollapse" />
        </div>

        <!-- Element properties component -->
        <Transition name="right-panel-fade">
        <div v-show="rightPanelTab === 'properties'">
          <!-- A default template: its settings shown, nothing can be changed -->
          <fieldset class="read-only-fieldset" :disabled="editLocked">
          <ElementProperties
            @update:bands="bands = $event"
            @delete-element="deleteElement"
            @fit-to-text="
              selectedElement &&
                autoFitElementHeight(
                  selectedElement.bandIndex,
                  selectedElement.elementIndex,
                  selectedElement.parentFrameIndex,
                )
            "
            @save-table-style="saveTableStyle"
            @update-table-style="updateTableStyle"
            @rename-table-style="renameTableStyle"
            @delete-table-style="deleteTableStyle"
            @configure-table="openTableConfigForSelection"
            @table-content="setTableContent"
            @fill-contents-list="fillContentsList"
            @configure-chart="openChartConfigForSelection"
            @page-setup-change="handlePageSetupChange"
          />
          </fieldset>
        </div>

        </Transition>

        <!-- AI Assistant panel -->
        <Transition name="right-panel-fade">
        <div v-if="SHOW_AI_ASSISTANT" v-show="rightPanelTab === 'ai'" class="ai-panel-container read-only-lockable" :inert="editLocked">
          <AIChatPanel
            :visible="rightPanelTab === 'ai'"
            :initial-height="aiChatPanelHeight"
            :mcp-context="mcpContext"
            :embedded="true"
            :show-settings="showAISettings"
            @update:show-settings="showAISettings = $event"
          />
        </div>
        </Transition>
        </template>
      </ResizablePanel>
      </Transition>
    </div>

    <!-- Bottom tab area -->
    <BottomPanel
      v-if="SHOW_DEVELOPER_TOOLS"
      :visible="showBottomPanel"
      :initial-height="bottomPanelHeight"
      @update:visible="showBottomPanel = $event"
      @size-change="handleBottomPanelSizeChange"
      @update:jrxml-content="jrxmlContent = $event"
      @copy-jrxml="copyJRXML"
      @save-jrxml="saveJRXML"
      @regenerate-jrxml="regenerateJRXML"
      @download-jrxml="downloadJRXML"
      @open-preview="openPdfPreview"
    />

    <!-- Drag feedback layer -->
    <DragFeedbackLayer :feedback="dragFeedback" />

    <!-- Field management modal -->
    <FieldManagementModal
      v-model:visible="showFieldModal"
      :field="isEditingParameter ? editingParameter : editingField"
      :is-parameter="isEditingParameter"
      @save="handleFieldSave"
    />

    <!-- Variable management modal -->
    <VariableManagementModal
      v-model:visible="showVariableModal"
      :variable="editingVariable"
      :report-fields="reportFields"
      :report-parameters="reportParameters"
      :report-variables="reportVariables"
      @save="handleVariableSave"
    />

    <!-- In-app confirmation (never the browser's confirm()) -->
    <!-- Cover / contents / last page designs, when adding such a page or choosing a design -->
    <DesignChooserModal
      v-model:visible="designChooser.visible"
      :kind="designChooser.kind"
      v-model:sheet="designChooser.sheet"
      :designs="chooserDesigns"
      v-model:match="designChooser.match"
      :match-pages="chooserMatchPages"
      :all-pages-note="designChooser.kind === 'contents' && designChooser.mode === 'replace'"
      :page-width="designContext(designChooser.kind !== 'contents' && designChooser.sheet).availableWidth"
      :page-height="designContext(designChooser.kind !== 'contents' && designChooser.sheet).availableHeight"
      @choose="applyChosenDesign"
    />

    <FillContentsModal
      :visible="fillDialog.visible"
      :row-count="fillDialog.rowCount"
      :heading-count="fillDialog.headingCount"
      :new-count="fillDialog.newCount"
      @choose="settleFill"
    />

    <ConfirmModal
      v-model:visible="confirmDialog.visible"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :confirm-text="confirmDialog.confirmText"
      :danger="confirmDialog.danger"
      @confirm="settleConfirm(true)"
      @cancel="settleConfirm(false)"
    />


    <!-- PDF preview modal -->
    <PdfPreviewModal
      :visible="showPdfPreview"
      :prepare="prepareReportForPreview"
      :saves-first="!readOnlyTemplate"
      :bands="bands"
      @update:visible="showPdfPreview = $event"
      @edit-table="openTableConfigByUuid"
      @edit-chart="openChartConfigByUuid"
    />

    <!-- Data table setup: source, columns, filters, sort, totals, theme -->
    <TableConfigModal
      v-model:visible="tableConfig.visible"
      :table="tableConfigTable"
      :table-width="tableConfigWidth"
      :initial-source-id="tableConfig.sourceId"
      :initial-column-key="tableConfig.columnKey"
      :existing-table-names="usedTableNames(bands)"
      :existing-dataset-names="usedDatasetNames(bands)"
      @apply="applyTableConfig"
    />

    <!-- Chart setup: type, source, what to show, filters -->
    <!-- A project table dropped on empty space: as a table or as a chart -->
    <DataDropChoice
      v-if="dataDropChoice"
      :x="dataDropChoice.x"
      :y="dataDropChoice.y"
      :source-name="dataDropChoice.drag.sourceName"
      :table-problem="dataDropChoice.tableProblem"
      @choose="chooseDataDropKind"
      @close="dataDropChoice = null"
    />
    <ChartConfigModal
      v-model:visible="chartConfig.visible"
      :binding="chartConfigElement?.binding"
      :chart-size="{ width: chartConfigElement?.width ?? 320, height: chartConfigElement?.height ?? 200 }"
      :initial-source-id="chartConfig.sourceId"
      :initial-column-key="chartConfig.columnKey"
      @apply="applyChartConfig"
    />

    <!-- Right-click context menu -->
    <div
      v-if="contextMenu.visible"
      class="context-menu-overlay"
      @click="contextMenu.visible = false"
      @contextmenu.prevent="contextMenu.visible = false"
    >
      <div
        class="context-menu"
        :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
      >
        <!-- Items in titled groups, each with its keys and a one-line tooltip,
             so users see what each group is for -->
        <div v-if="contextMenu.type === 'element'" class="context-menu-items">
          <div class="context-menu-heading">{{ t("editor.contextMenu.groups.edit") }}</div>
          <!-- Copy and paste take one item: not offered for several -->
          <template v-if="!severalSelected">
            <div
              class="context-menu-item"
              :title="t('editor.contextMenu.hints.copy')"
              @click="handleContextMenuAction('copy')"
            >
              <Copy class="menu-icon" :size="16" />
              <span class="menu-label">{{ t("actions.copy") }}</span>
              <kbd class="menu-keys">{{ menuKeys("Mod", "C") }}</kbd>
            </div>
            <div
              class="context-menu-item"
              :class="{ 'is-unavailable': !contextMenu.canPaste }"
              :title="t(contextMenu.canPaste ? 'editor.contextMenu.hints.paste' : 'editor.contextMenu.hints.pasteEmpty')"
              @click="handleContextMenuAction('paste')"
            >
              <ClipboardPaste class="menu-icon" :size="16" />
              <span class="menu-label">{{ t("actions.paste") }}</span>
              <kbd class="menu-keys">{{ menuKeys("Mod", "V") }}</kbd>
            </div>
          </template>
          <div
            class="context-menu-item is-danger"
            :title="t(severalSelected ? 'editor.contextMenu.hints.deleteSeveral' : 'editor.contextMenu.hints.delete')"
            @click="handleContextMenuAction('delete')"
          >
            <Trash2 class="menu-icon" :size="16" />
            <span class="menu-label">{{ t("actions.delete") }}</span>
            <kbd class="menu-keys">{{ menuKeys("Delete") }}</kbd>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-heading">{{ t("editor.contextMenu.groups.order") }}</div>
          <div
            class="context-menu-item"
            :title="t('editor.contextMenu.hints.bringToFront')"
            @click="handleContextMenuAction('bringToFront')"
          >
            <BringToFront class="menu-icon" :size="16" />
            <span class="menu-label">{{ t("editor.contextMenu.bringToFront") }}</span>
          </div>
          <div
            class="context-menu-item"
            :title="t('editor.contextMenu.hints.sendToBack')"
            @click="handleContextMenuAction('sendToBack')"
          >
            <SendToBack class="menu-icon" :size="16" />
            <span class="menu-label">{{ t("editor.contextMenu.sendToBack") }}</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-heading">{{ t("editor.contextMenu.groups.look") }}</div>
          <div
            class="context-menu-item"
            :title="t('resetStyle.hint')"
            @click="handleContextMenuAction('resetStyle')"
          >
            <RotateCcw class="menu-icon" :size="16" />
            <span class="menu-label">{{ t("resetStyle.label") }}</span>
          </div>
          <!-- Item inside a box or frame: one of the two, never both -->
          <template v-if="selectedBoxItem">
            <div class="context-menu-divider"></div>
            <div class="context-menu-heading">{{ t("editor.contextMenu.groups.box") }}</div>
            <div
              v-if="selectedBoxItem.isPart"
              class="context-menu-item"
              :title="t('editor.contextMenu.hints.moveOutOfBox')"
              @click="handleContextMenuAction('moveOutOfBox')"
            >
              <SquareArrowOutDownRight class="menu-icon" :size="16" />
              <span class="menu-label">{{ t("framePresets.moveOutOfBox") }}</span>
            </div>
            <div
              v-else
              class="context-menu-item"
              :title="t('editor.contextMenu.hints.addToBox')"
              @click="handleContextMenuAction('addToBox')"
            >
              <SquarePlus class="menu-icon" :size="16" />
              <span class="menu-label">{{ t("framePresets.addToBox") }}</span>
            </div>
          </template>
        </div>
        <div v-else class="context-menu-items">
          <div
            class="context-menu-item"
            :class="{ 'is-unavailable': !contextMenu.canPaste }"
            :title="t(contextMenu.canPaste ? 'editor.contextMenu.hints.pasteHere' : 'editor.contextMenu.hints.pasteEmpty')"
            @click="handleContextMenuAction('paste')"
          >
            <ClipboardPaste class="menu-icon" :size="16" />
            <span class="menu-label">{{ t("actions.paste") }}</span>
            <kbd class="menu-keys">{{ menuKeys("Mod", "V") }}</kbd>
          </div>
        </div>
      </div>
    </div>

    <!-- The Image tile's picture chooser: the picture comes first, then the image is added -->
    <PictureChooserModal
      v-model:visible="tilePicture.open"
      :initial-tab="tilePicture.tab"
      @choose="addImageWithPicture"
    />
  </div>
</template>

<script setup lang="ts">
import AddPageMenu from "./designer/AddPageMenu.vue";
import {
  SHOW_AI_ASSISTANT,
  SHOW_CHARTS,
  SHOW_DEVELOPER_TOOLS,
  SHOW_DOWNLOAD_JRXML,
  SHOW_IMAGE_ELEMENT,
} from "@/config/appEnvironment";
import ResizablePanel from "./panels/ResizablePanel.vue";
import DesignerCanvas from "./designer/DesignerCanvas.vue";
import HelpMenu from "./help/HelpMenu.vue";
import FirstTimeTip from "./help/FirstTimeTip.vue";
import HelpPanel from "./help/HelpPanel.vue";
import HelpDockTab from "./help/HelpDockTab.vue";
import { keyLabel } from "@/utils/helpDocs";
import FieldManagementModal from "./modals/FieldManagementModal.vue";
import PdfPreviewModal from "./modals/PdfPreviewModal.vue";
import ConfirmModal from "./modals/ConfirmModal.vue";
import FillContentsModal, { type FillMode } from "./modals/FillContentsModal.vue";
import TableConfigModal from "./modals/TableConfigModal.vue";
import ChartConfigModal from "./modals/ChartConfigModal.vue";
import { chartDataVersion, ensureChartData } from "../utils/chart/chartDataStore";
import { barcodeLibraryLoaded, ensureBarcodeLibrary } from "../utils/barcode/barcodeImage";
import { buildBarcodeElement, tableColumnBarcode, type BarcodeType } from "../utils/barcode/barcodeTypes";
import VariableManagementModal from "./modals/VariableManagementModal.vue";
import BaseModal from "./modals/BaseModal.vue";
import BottomPanel from "./panels/BottomPanel.vue";
import PanelToggleButton from "./panels/PanelToggleButton.vue";
import AIChatPanel from "./ai/AIChatPanel.vue";
import PanelTabs from "./common/PanelTabs.vue";
import ElementLibrary from "./ElementLibrary.vue";
import DataDropChoice, { type DataDropKind } from "./designer/DataDropChoice.vue";
import FileManager from "./designer/controls/FileManager.vue";
import ZoomControls from "./designer/controls/ZoomControls.vue";
import ElementProperties from "./designer/properties/ElementProperties.vue";
import AccountMenu from "./common/AccountMenu.vue";
import SnapMenu from "./designer/SnapMenu.vue";
import HeaderMoreMenu from "./designer/HeaderMoreMenu.vue";
import MultiSelectToolbar from "./designer/MultiSelectToolbar.vue";
import AlignmentGuides from "./designer/AlignmentGuides.vue";
import DragFeedbackLayer from "./designer/DragFeedbackLayer.vue";
import { NButton } from "naive-ui";
import {
  BringToFront,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  FilePlus,
  Lock,
  Redo2,
  Eraser,
  SendToBack,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  PanelBottom,
  PanelBottomClose,
  Sparkles,
  SquareArrowOutDownRight,
  SquarePlus,
  Trash2,
  Undo2,
} from "@lucide/vue";
import type {
  Band,
  BandType,
  ChartElement,
  ContentsListElement,
  CustomTableElement,
  DesignElement,
  DraggingInfo,
  FrameElement,
  PageGeometry,
  ReportField,
  ReportParameter,
  ReportVariable,
  TableElement,
  TextFieldElement,
} from "../types";
import type {
  ChartBinding,
  ChartType,
  DataColumn,
  DataRow,
  ProjectField,
  ReportSourceRef,
  SavedTableStyle,
  TableDataBinding,
  TableLook,
} from "@/types/dataSource";
import {
  applyProjectValue,
  canTakeProjectField,
  isHeadingNumberPart,
  projectFieldSize,
} from "@/utils/projectFields";
import { buildProjectListTable } from "@/utils/projectTables";
import { fetchDefaultTemplate, fetchNewestCopyId, useCopyTemplate } from "@/queries/reportCatalogQueries";
import { ApiError } from "@/services/apiClient";
import { reportServerErrorText } from "@/services/helpers/reportCatalogMappers";
import SkeletonBlock from "@/components/common/SkeletonBlock.vue";
import { isProjectListSource } from "@/queries/dataSourceQueries";
import { loadReportDefaults } from "@/utils/reportDefaults";
import {
  endDataSourceDrag,
  isDataSourceDrag,
  readDataSourceDrag,
  type DataSourceDragPayload,
} from "@/utils/table/dataDrag";
import { MIN_TABLE_COLUMN_WIDTH, tableWidthFor } from "@/utils/table/dataBinding";
import {
  PLACEHOLDER_COLUMN_COUNT,
  TABLE_BARCODE_ROW_HEIGHT,
  TABLE_ROW_HEIGHT,
  evenColumnWidths,
  scaleColumnWidths,
  scaleTableRows,
  snapTableHeight,
  tableHeight,
  toColumnBinding,
} from "@/utils/table/dataTable";
import { createTableStyleId, parseSavedTableStyles, resolveLook } from "@/utils/table/tableThemes";
import {
  collectBoundTables,
  ensureUniqueTableDatasets,
  usedDatasetNames,
  usedTableNames,
} from "@/utils/table/tableDocument";
import type { MCPContext, PageToolRequest } from "@/mcp";
import { checkWebMCPSupport } from "@/utils/browserCompatibility";
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useServerTemplateSave } from "@/composables/useServerTemplateSave";
import { storeToRefs } from "pinia";
import { useChosenProjectStore } from "@/stores/chosenProject";
import { useReportStore } from "@/stores/report";
import { useSelectionStore } from "@/stores/selection";
import { useEditorStore } from "@/stores/editor";
import { useFilesStore } from "@/stores/files";
import { useHelpStore } from "@/stores/help";
import { useUserSettingsStore } from "@/stores/userSettings";
import { adaptContentToPage, fitContentToPage, scaleElementsToArea } from "@/utils/pageFit";
import { cleanLegacyAutoDateElement } from "@/utils/autoDate";
import { findTableOfContents, headingNumberText, headingNumbering, listChain, otherTableOfContents, sectionHeadings, syncFollowingLists, takeTableOfContents } from "@/utils/headingSync";
import { planBandFit, type BandFitPlan } from "@/utils/bandFit";
import { planTextFit, type TextFitElement } from "@/utils/textFit";
import {
  nextGridLine,
  snapEdge,
  snapMove,
  snapToGrid,
  type GridStep,
  type SnapGuides,
  type SnapOptions,
  type SnapRect,
  type SnapTargets,
} from "@/utils/snapping";
import {
  ALL_CONFIGURABLE_BANDS,
  BAND_CONSTANTS,
  BAND_TYPE_CONSTANTS,
  getEffectiveDefaultBandLimits,
  ELEMENT_CONSTANTS,
  FONT_CONSTANTS,
  getDefaultElementSize,
  KEYBOARD_CONSTANTS,
  PANEL_CONSTANTS,
  PANEL_MOTION,
  prefersReducedMotion,
  REPORT_CONSTANTS,
  UI_CONSTANTS,
  TEMPLATE_NAME_MAX_LENGTH,
  getEffectiveDefaultBandConfig,
  WORKING_COPY_WRITE_DELAY_MS,
} from "../constants/constants";
import { clearWorkingCopy, markWorkingCopySaved, readWorkingCopy, writeWorkingCopy } from "@/utils/workingCopy";
import type { TemplateWorkingCopy } from "@/types/template";

// Import newly created utility functions and constants
import { getBandDisplayName } from "../utils/bandUtils";
import {
  buildRulerMarks,
  sectionGridStep,
  type RulerLabel,
  type RulerTick,
} from "../utils/rulerUtils";


// Import element bounds validation utility
import { getOutOfBoundsElements } from "../utils/elementBoundsValidator";
import {
  calculateTextElementHeight,
  containsPicture,
  getImageShape,
  measureTextElementWidth,
  refreshUuids,
  setImagePicture,
} from "../utils/elementUtils";
import { toImageExpression } from "../services/imageService";
import type { ChosenPicture } from "../types/projectPhoto";
import {
  applyBorderPreset,
  buildFrameTemplate,
  clampPositionInBox,
  clampRectInBox,
  findPageBorder,
  isBoxPart,
  markBoxPart,
  releaseBoxPart,
  fitFrameContent,
  frameFitReference,
  frameMinimumSize,
  isFrameTemplateType,
  PAGE_BORDER_TYPE,
  PRESET_SIDE_INSET,
  type FrameTemplateContext,
} from "../utils/framePresets";
import { emptyDataTable, emptyTypedTable, typedTableFromData } from "../utils/table/tableConversion";
import { resetElementStyle } from "../utils/resetStyle";
import {
  collectHeadings,
  entriesFor,
  hasProperty,
  minContentsListWidth,
  minContentsRowHeight,
  rowsThatFit,
  sectionHeadingParts,
  SECTION_HEADING_PROPERTY,
  shownCount,
  SUB_HEADING_PROPERTY,
  syncContentsListSize,
} from "../utils/contentsList";
import {
  buildContentsDesign,
  buildCoverDesign,
  buildLastDesign,
  CONTENTS_DESIGN_TYPES,
  COVER_DESIGN_TYPES,
  isContentsDesignType,
  isCoverDesignType,
  isLastDesignType,
  LAST_DESIGN_TYPES,
  matchingDesign,
  unwrapLegacyCoverFrames,
  type ContentsDesignType,
} from "../utils/pageDesigns";
import DesignChooserModal from "./modals/DesignChooserModal.vue";
import PictureChooserModal from "./modals/PictureChooserModal.vue";
import {
  isSpecialPage,
  normalPagesEnd,
  pageKind,
  specialPageArea,
  shiftPages,
  specialPageProblem,
  specialPages,
  type SpecialPageKind,
  type SpecialPageProblem,
} from "../utils/specialPages";
import { fetchTableRows } from "../composables/useTableRows";
import {
  buildCustomTable,
  MIN_COLUMN_WIDTH,
  MIN_ROW_HEIGHT,
  scaleSizes,
  syncTableSize,
} from "../utils/customTable";
import {
  buildReportPart,
  CONTENTS_TILE_TYPE,
  isFullWidthPart,
  isReportPartType,
  reportPartBand,
  type ReportPartType,
} from "../utils/reportParts";
import { useBoundaryDetection } from "@/composables/useBoundaryDetection";
import { useAlignmentSystem } from "@/composables/useAlignmentSystem";
import { useDragFeedback } from "@/composables/useDragFeedback";
import { useServerTemplateCreate } from "@/composables/useServerTemplateCreate";
import { isServerTemplateId, newLocalTemplateId } from "@/utils/templateIds";

// Ensure DOMParser is available in the browser environment
// Removed the unused getDOMParser function
import {
  generateJRXMLContent,
  parseJRXMLContent,
} from "../utils/jrxmlGenerator";

// Import the notification manager
import notification from "../utils/notification";
import {
  buildPaginationElement,
  findPaginationTargetBand,
  isPagination,
  PAGE_NUMBER_TYPE,
  placePaginationInBand,
  type PaginationPosition,
} from "../utils/paginationPresets";
import { buildDateElement, DATE_ELEMENT_TYPE, isDateElement } from "../utils/dateElement";
import { isProjectValue } from "../utils/projectValue";
import { canvasShowsHtml, formatCanvasText } from "../utils/canvasText";
import { runTemplatePdf } from "../utils/reportRun";
import type { TemplatePdfRun } from "@/types/reportCatalog";
import {
  buildLocationElement,
  getLocationSetup,
  setLocationSetup,
  isLocationAddress,
  isLocationElement,
  isLocationPart,
  LOCATION_ELEMENT_TYPE,
  toPlace,
  updateLocation,
  type Place,
  type PlaceField,
} from "../utils/location/locationElement";
import { ensureLocationMaps, refreshLocationMaps } from "../utils/location/locationMaps";
import { buildWatermarkElement, findWatermark, isWatermark, WATERMARK_TYPE } from "../utils/watermark/watermarkElement";
import { ensureWatermarks, refreshWatermarks } from "../utils/watermark/watermarkPictures";
import { buildChartElement } from "../utils/chart/chartElement";
import { startDragScrolling, type DragScrollSession } from "../utils/dragAutoScroll";
import {
  createElement,
  getAllElements as getAllElementConfigs,
} from "@/components/elements/ElementRegistry";
import { TemplateContentProblem } from "@/enums/templateContentProblem";

// Import the default JRXML example file

const { t, te, locale } = useI18n();

// Designer state lives in Pinia stores (src/stores): the report model and
// undo/redo, what is selected, and how the designer is shown (zoom, snapping,
// panels). Each starts fresh when the designer opens.
const reportStore = useReportStore();
const selectionStore = useSelectionStore();
const editorStore = useEditorStore();
const filesStore = useFilesStore();
// The project chosen in the Preview window this session (a template has none)
const chosenProject = useChosenProjectStore();
const helpStore = useHelpStore();
reportStore.reset();
selectionStore.reset();
editorStore.reset();
filesStore.resetCurrentFile(t("fileManager.untitledReport"));

// Panels: which are open, their sizes and tabs
const {
  activeTab,
  showLeftPanel,
  showRightPanel,
  showBottomPanel,
  showAIChat,
  aiChatPanelHeight,
  rightPanelTab,
  propertyPanelWidth,
  rightPanelCollapsed,
  leftPanelWidth,
  leftPanelCollapsed,
  bottomPanelHeight,
} = storeToRefs(editorStore);

// The right panel's tabs: Settings, and the AI Assistant when it is offered
const rightPanelTabs = computed(() => [
  { id: "properties", label: t("properties.title"), icon: SlidersHorizontal },
  ...(SHOW_AI_ASSISTANT ? [{ id: "ai", label: t("ai.title"), icon: Sparkles }] : []),
]);

// Browser compatibility check
const browserSupport = ref(checkWebMCPSupport());
const isAIAssistantSupported = computed(() => browserSupport.value.isSupported);

// MCP context: what the AI tools borrow from the designer (they read and
// change the report through the stores)
const mcpContext = computed<MCPContext>(() => ({
  selectElement,
  undo: () => undo(),
  redo: () => redo(),
  onPageSetupChange: (before) => handlePageSetupChange(before),
  // check_pdf: the same as Preview PDF (saved, then run on the report server
  // for the project chosen in the Preview window this session)
  buildPdf: async () => {
    const projectId = chosenProject.project?.id;
    if (!projectId) throw new Error(t("pdfPreview.errors.noProject"));
    return runTemplatePdf({ ...(await prepareReportForPreview()), projectId });
  },
  pageTool: (request) => runPageTool(request),
}));

// DesignerCanvas component reference
const designerCanvasRef = ref<any>(null);

// The report model, its JRXML and undo/redo (report store)
const {
  jrxmlContent,
  reportProperties,
  bands,
  pageCount,
  reportFields,
  reportParameters,
  subDatasets,
  tableStyles,
  reportVariables,
  reportGroups,
  paperWidth,
  paperHeight,
  totalPages,
  historyStack,
  redoStack,
} = storeToRefs(reportStore);
const { saveStateToHistory } = reportStore;

// The open template: its name (the header's) and id (the server row's once
// it is on the report server)
const { currentFileName, currentFileId } = storeToRefs(filesStore);

// Editable document title in header (Google Docs style)
const headerFileName = ref(currentFileName.value);
const isTitleEditing = ref(false);

watch(currentFileName, (newVal) => {
  if (newVal !== headerFileName.value) {
    headerFileName.value = newVal;
  }
});

// The header's name keeps at most TEMPLATE_NAME_MAX_LENGTH letters, typed or
// pasted: the rest is cut off and a warning says so (once per few seconds,
// not on every key held down)
let titleLimitWarnedAt = 0;
function limitHeaderTitle() {
  if (headerFileName.value.length <= TEMPLATE_NAME_MAX_LENGTH) return;
  headerFileName.value = headerFileName.value.slice(0, TEMPLATE_NAME_MAX_LENGTH);
  if (Date.now() - titleLimitWarnedAt < 3000) return;
  titleLimitWarnedAt = Date.now();
  notification.warning(t("editorHeader.nameTooLong", { max: TEMPLATE_NAME_MAX_LENGTH }));
}

function handleHeaderTitleCommit() {
  isTitleEditing.value = false;
  if (!renameReport(headerFileName.value)) {
    headerFileName.value = currentFileName.value || t("fileManager.untitledReport");
  }
}

// The report's one name (header, Template Settings, the saved file, the name
// inside the report file); an empty name is refused
function renameReport(name: string): boolean {
  const trimmed = name.trim().slice(0, TEMPLATE_NAME_MAX_LENGTH).trim();
  if (!trimmed) return false;
  if (trimmed === currentFileName.value) return true;
  currentFileName.value = trimmed;
  reportStore.updateJrxml();
  scheduleAutoSave(true);
  return true;
}

// Auto-save state and helpers
// Whether the latest changes are saved (files store)
const { saveStatus } = storeToRefs(filesStore);
const isLoadingFile = ref(false);
// A default template (the report server's, read only) being looked at: the
// browser id it is shown under, its name and its server id (sourceId)
const openedDefaultTemplate = ref<{ fileId: string; name: string; isDefault: boolean; sourceId?: string } | null>(null);
// Its file is still being fetched
const openingDefaultTemplate = ref(false);
// The open template is a default being looked at (not saved as the user's yet)
const viewingDefaultTemplate = computed(() => {
  const opened = openedDefaultTemplate.value;
  return !!opened && opened.fileId === currentFileId.value;
});
// A default template can only be looked at, previewed and duplicated: every
// editing tool is off (header tools, library, page, settings, AI, keys,
// right-click, drops) and the report store puts back anything that slips through
const readOnlyTemplate = computed(() => viewingDefaultTemplate.value);
watch(readOnlyTemplate, (locked) => (reportStore.readOnly = locked), { immediate: true });
// While the template is being read or made on the server nothing can be
// changed yet (header name, panels, tools are faded and take no clicks)
const templateBusy = computed(() => openingDefaultTemplate.value || creatingTemplate.value);
const editLocked = computed(() => readOnlyTemplate.value || templateBusy.value);
let blockedToastAt = 0;
watch(
  () => reportStore.blockedChanges,
  () => {
    if (Date.now() - blockedToastAt < 3000) return;
    blockedToastAt = Date.now();
    notification.info(t("reportCatalog.defaultTemplates.readOnly"));
  },
);
// The bar's texts: a default template's, or one of the tenant's own on the server
const openedTemplateTexts = computed(() => "reportCatalog.defaultTemplates");
const copyDialogOpen = ref(false);
// A new template (Create template, File → New, /designer) is made on the
// report server at once under a free "Untitled Template N" and opened from
// there at /designer/<id> (useServerTemplateCreate)
const creatingTemplate = ref(false);
// Templates just made here: their server content is the create's own HTML
// template, so opening them as an empty layout needs no warning
const newServerTemplateIds = new Set<string>();
const { createServerTemplate } = useServerTemplateCreate();
// The user's Default Settings (a new template takes them, read again first)
const userSettings = useUserSettingsStore();

// The open template saved to the report server (PUT /v2/reports/{id}/edit)
// once the changes pause, and at once when it is left. The server is the only
// place a template is kept: nothing goes into this browser's storage
const serverSave = useServerTemplateSave({
  snapshot: () => {
    if (isLoadingFile.value) return null;
    const id = currentFileId.value;
    if (!isServerTemplateId(id) || readOnlyTemplate.value || !changedSinceOpen(id)) return null;
    return { id, name: currentFileName.value.trim() || openedTemplateName, jrxml: reportStore.jrxmlContent };
  },
  onSaved: (saved) => {
    // The server's name is now this one, and it has changes: an undo back to
    // how the template opened is saved too
    if (saved.id === currentFileId.value) {
      openedTemplateName = saved.name;
      savedTemplateId = saved.id;
      // Changes the server never got (a working copy put back) are now there
      if (saveAnywayId === saved.id) saveAnywayId = "";
    }
    // The browser's working copy of it is now on the server too
    writeWorkingCopyNow();
    markWorkingCopySaved(saved.id, saved.jrxml, saved.name);
  },
  // Developers' console: why a save was sent
  reason: () => {
    const id = currentFileId.value;
    const why: string[] = [];
    if (reportStore.userSteps !== openedAtStep) why.push(`${reportStore.userSteps - openedAtStep} step(s) by the user`);
    if (currentFileName.value !== openedTemplateName) why.push(`renamed "${openedTemplateName}" → "${currentFileName.value}"`);
    if (savedTemplateId === id) why.push("saved before in this visit");
    if (saveAnywayId === id) why.push("to be saved anyway (new template, Preview, or browser changes put back)");
    return why.join(", ") || "nothing";
  },
});

// ---- The open template's working copy in this browser (utils/workingCopy.ts)
// Every change is kept here too (model, undo / redo steps, JRXML, name), so a
// refresh or a closed tab loses nothing while the server's edit request is on
// its way or failed. One template only: opening another one drops it.
let workingCopyTimer: ReturnType<typeof setTimeout> | null = null;
// The last write held the current changes (closing then needn't ask)
let workingCopyHoldsChanges = false;
function writeWorkingCopyNow(): void {
  if (workingCopyTimer) clearTimeout(workingCopyTimer);
  workingCopyTimer = null;
  const id = currentFileId.value;
  // Only the tenant's own server templates that were changed (a default is read only)
  if (isLoadingFile.value || templateBusy.value || !isServerTemplateId(id) || readOnlyTemplate.value) return;
  if (!changedSinceOpen(id)) return;
  const name = currentFileName.value.trim() || openedTemplateName;
  const jrxml = reportStore.jrxmlContent;
  const before = readWorkingCopy();
  // Still what the server has (the same JRXML and name as a copy it confirmed)
  const serverHas = !!before && before.templateId === id && before.serverHas && before.jrxml === jrxml && before.name === name;
  workingCopyHoldsChanges = writeWorkingCopy({
    templateId: id,
    name,
    jrxml,
    serverHas,
    updatedAt: Date.now(),
    state: reportStore.workingState(),
  });
}
function scheduleWorkingCopy(): void {
  if (workingCopyTimer) clearTimeout(workingCopyTimer);
  workingCopyTimer = setTimeout(writeWorkingCopyNow, WORKING_COPY_WRITE_DELAY_MS);
}

// Every label the save badge can show (it keeps the widest one's room)


// Leaving the template (another one, a new one, the page closing or hidden):
// its changes are sent to the server at once
function flushAutoSave(): void {
  void serverSave.flush();
}

// The page closing: saved at once, and the browser asks first while the
// server doesn't have the changes yet (they exist nowhere else)
function handleBeforeUnload(event: BeforeUnloadEvent) {
  flushAutoSave();
  writeWorkingCopyNow();
  // Kept in this browser: they come back when the template is opened again
  if (serverSave.hasUnsaved() && !workingCopyHoldsChanges) {
    event.preventDefault();
    event.returnValue = "";
  }
}

// The tab hidden (switched away, minimised, closed on a phone): saved at once
function handleVisibilityChange() {
  if (document.visibilityState !== "hidden") return;
  flushAutoSave();
  writeWorkingCopyNow();
}

// A change: saved on the server once the changes pause (`immediate`: at
// once, e.g. a rename). `quiet`: a write the designer made by itself (no
// "Saving…" in the header)
function scheduleAutoSave(immediate = false, quiet = false) {
  if (isLoadingFile.value) return;
  scheduleWorkingCopy();
  if (immediate) void serverSave.flush();
  else serverSave.schedule(quiet);
}

// Ctrl+S and the save badge after a failure: saved on the server now
async function saveNow(): Promise<void> {
  if (readOnlyTemplate.value) return;
  const ok = await serverSave.flush(true);
  // Asked for with Ctrl+S: say how it went (a failure's reason is also in the console)
  if (ok) notification.success(t("notifications.fileSavedSuccess"));
  else notification.error(t("reportCatalog.save.failedShort"));
}

function onTitleEnter(e: Event) {
  (e.target as HTMLInputElement)?.blur();
}

// Update the page title
watch(
  currentFileName,
  (newName) => {
    document.title = newName
      ? `${newName} - ${t("app.title")}`
      : t("app.title");
  },
  { immediate: true },
);

// Watch for language changes and update the title
watch(
  () => t("app.title"),
  () => {
    const name = currentFileName.value;
    document.title = name ? `${name} - ${t("app.title")}` : t("app.title");
  },
);

// File → New, Alt+N: a new template made on the report server and opened
function createNewFile() {
  flushAutoSave();
  void createAndOpenServerTemplate(t("fileManager.untitledReport"));
}

// Makes a template on the report server and opens it from there at
// /designer/<id>: a new one under the first free "Untitled Template N" over
// every template's name, or (`jrxml`) a .jrxml from the computer under its
// file's name, its JRXML held in memory (`uploadedJrxml`, never in the
// browser's storage) until it opens and is saved on the server. When it
// fails, the open template stays with a message
async function createAndOpenServerTemplate(wanted: string, jrxml?: string): Promise<void> {
  if (creatingTemplate.value) return;
  creatingTemplate.value = true;
  try {
    const { name, id } = await createServerTemplate(wanted, { exactName: jrxml !== undefined });
    if (!id) {
      notification.error(t("reportCatalog.create.notFound", { name }));
      return;
    }
    if (jrxml !== undefined) uploadedJrxml = { id, jrxml };
    else newServerTemplateIds.add(id);
    const go = typeof route.params.id === "string" && route.params.id ? router.push : router.replace;
    await go({ name: "designer", params: { id } });
  } catch (error) {
    const reason = await reportServerErrorText(error, t("reportCatalog.errors.server"));
    notification.error(t("reportCatalog.create.failed", { reason }));
  } finally {
    creatingTemplate.value = false;
  }
}

// A .jrxml from the computer for a template just made on the server, opened
// with it and saved there at once (in memory only)
let uploadedJrxml: { id: string; jrxml: string } | null = null;
// The template opened from the server: the name it came with, so a rename
// counts as a change
let openedTemplateName = "";
// The open template has been saved on the server since it opened
let savedTemplateId = "";
// The open template is to be saved on the server even unchanged: it was just
// made and took the user's Default Settings (so it keeps them), or Preview PDF
// runs it while the server holds no JRXML for it (opened as an empty layout)
let saveAnywayId = "";
// The open server template's Jmix report (what Preview PDF runs), and whether
// its server content couldn't be opened (no JRXML there yet)
let templateReportId = "";
let templateReportParameters: TemplatePdfRun["parameters"] = [];
let openedWithoutJrxml = false;

// The user's steps counted when the template opened (reportStore.userSteps:
// a change recorded for undo, an undo, a redo)
let openedAtStep = 0;
// Changed since it opened: a step the user took (not the designer's own
// syncs, nor undo steps brought back with the working copy), renamed, or
// saved (its changes stay saved, an undo back included)
function changedSinceOpen(id: string): boolean {
  return (
    reportStore.userSteps !== openedAtStep ||
    currentFileName.value !== openedTemplateName ||
    savedTemplateId === id ||
    saveAnywayId === id
  );
}

// Available elements
const elements = computed(() =>
  getAllElementConfigs()
    .map((config) => ({ type: config.type, name: config.name })),
);

// Define the element interfaces
// Using the Pen and Box interfaces imported from types/index.ts

// Using the interfaces imported from types/index.ts

// Multi-page state and methods


// afterPage: 1-based page the new one follows (default: at the end). Detail
// content of later pages moves down one page.
const addNewPage = (afterPage?: number) => {
  saveStateToHistory();
  // Normal pages always come after the cover and contents pages, and before the last page
  const end = normalPagesEnd(reportProperties.value, totalPages.value);
  const insertAt = Math.max(
    specialPages(reportProperties.value).count,
    typeof afterPage === "number" ? Math.min(afterPage, end) : end,
  );
  reportStore.insertPages(insertAt);
  notification.success(t("editor.pageAdded", { page: insertAt + 1 }));
  updateJRXML();
};

// The AI assistant runs the page actions too (runPageTool): its whole message
// is one undo step, recorded before, and it asks the user itself before
// replacing a page's content
let aiDriven = false;
const recordPageStep = () => {
  if (!aiDriven) saveStateToHistory();
};

const deletePage = (pageIndex: number) => {
  const special = specialPages(reportProperties.value);
  const kind = pageKind(reportProperties.value, pageIndex);
  // One normal page always stays
  if (kind === "normal" && normalPagesEnd(reportProperties.value, totalPages.value) - special.count <= 1) {
    notification.warning(t("specialPages.lastNormalPage"));
    return;
  }
  recordPageStep();
  const newTotal = totalPages.value - 1;
  const detailBand = bands.value.find(
    (b) => b.type === BAND_TYPE_CONSTANTS.DETAIL,
  );
  if (detailBand && detailBand.elements) {
    detailBand.elements = detailBand.elements.filter(
      (el: any) => (el.pageIndex ?? 0) !== pageIndex,
    );
    detailBand.elements.forEach((el: any) => {
      if ((el.pageIndex ?? 0) > pageIndex) {
        el.pageIndex = (el.pageIndex ?? 0) - 1;
      }
    });
  }
  selectedElement.value = null;
  if (kind === "cover") {
    reportProperties.value.coverPage = false;
    delete reportProperties.value.fullPageCover;
  }
  if (kind === "contents") reportProperties.value.contentsPages = special.contents - 1;
  if (kind === "last") {
    reportProperties.value.lastPage = false;
    delete reportProperties.value.fullPageLast;
  }
  if (kind !== "normal" && (kind !== "contents" || special.contents <= 1)) forgetPageDesign(kind);
  pageCount.value = Math.max(1, newTotal);
  notification.info(
    kind === "normal"
      ? t("editor.pageDeleted", { page: pageIndex + 1 })
      : t(`specialPages.${kind}Deleted`),
  );
  updateJRXML();
};

// ---- Cover, contents and last pages (utils/specialPages.ts) ----

// The ready-made design a special page no longer has (the picker offers designs matching the others)
const forgetPageDesign = (kind: SpecialPageKind) => {
  const designs = reportProperties.value.pageDesigns;
  if (!designs?.[kind]) return;
  const { [kind]: _gone, ...rest } = designs;
  if (Object.keys(rest).length) reportProperties.value.pageDesigns = rest;
  else delete reportProperties.value.pageDesigns;
};

// The template's Table of Contents, when `element` (one, or a box holding one)
// would be a second one: one per template (its own parts, a second column or a
// later contents page, don't count)
let existingContentsToc: ContentsListElement | null = null;
const secondContentsProblem = (element: DesignElement): SpecialPageProblem | null => {
  const all = bands.value.filter((b) => b.type !== BAND_TYPE_CONSTANTS.BACKGROUND).flatMap((b) => b.elements ?? []);
  existingContentsToc = otherTableOfContents(all, element);
  return existingContentsToc ? "secondContents" : null;
};

// What stops an element from going on a Detail page (cover / contents rules,
// one Table of Contents per template)
const pageProblem = (element: DesignElement, pageIndex: number): SpecialPageProblem | null =>
  specialPageProblem(element, pageKind(reportProperties.value, pageIndex)) ?? secondContentsProblem(element);

const warnSpecialPageProblem = (problem: SpecialPageProblem) => {
  notification.warning(t(`specialPages.notAllowed.${problem}`));
  // Show the Table of Contents that is already there
  if (problem === "secondContents" && existingContentsToc?.uuid) selectionStore.revealUuid = existingContentsToc.uuid;
};

// The first item on a page that can't be on a cover or contents page
const specialProblemOnPage = (pageIndex: number, kind: SpecialPageKind): SpecialPageProblem | null => {
  const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
  for (const el of detail?.elements ?? []) {
    if ((el.pageIndex ?? 0) !== pageIndex) continue;
    const problem = specialPageProblem(el, kind);
    if (problem) return problem;
  }
  return null;
};

// A new empty page at `at` (later pages move down one)
const insertEmptyPage = (at: number) => reportStore.insertPages(at);

// Another contents page with the last one's design: its items copied, and its
// Table of Contents carrying on the first one (rows that don't fit flow onto it)
const addContentsPageLikeLast = () => {
  const props = reportProperties.value;
  const { contents, count } = specialPages(props);
  const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
  if (!detail || !contents) return;
  recordPageStep();
  const source = detail.elements.filter((el) => (el.pageIndex ?? 0) === count - 1);
  insertEmptyPage(count);
  props.contentsPages = contents + 1;
  for (const el of source) {
    const copy = JSON.parse(JSON.stringify(el)) as DesignElement;
    refreshUuids(copy);
    copy.pageIndex = count;
    if (copy.type === "contentsList" && el.type === "contentsList") {
      copy.list.continues = listChain(detail.elements, el)[0]!.uuid;
      copy.list.entries = [];
      syncContentsListSize(copy);
    }
    detail.elements.push(copy);
  }
  notification.success(t("specialPages.contentsAddedSameDesign"));
  updateJRXML();
};

type PageAction =
  | "addCover"
  | "makeCover"
  | "coverToNormal"
  | "addContents"
  | "makeContents"
  | "contentsToNormal"
  | "addLast"
  | "makeLast"
  | "lastToNormal"
  | "chooseDesign"
  | "addToc"
  | "wholeSheet"
  | "keepMargins"
  | "watermark";

// ---- Designs for the cover, contents and last pages (utils/pageDesigns.ts) ----

const designChooser = reactive<{
  visible: boolean;
  kind: SpecialPageKind;
  mode: "add" | "replace";
  pageIndex: number;
  // Cover / last page: use the whole sheet, edge to edge
  sheet: boolean;
  // The other special pages given the matching design too ("Change my
  // contents page to match" / "Add a matching last page")
  match: SpecialPageKind[];
}>({ visible: false, kind: "cover", mode: "add", pageIndex: 0, sheet: true, match: [] });

// Whether the report has that special page
const hasSpecialPage = (kind: SpecialPageKind) => {
  const special = specialPages(reportProperties.value);
  return kind === "cover" ? special.cover : kind === "contents" ? special.contents > 0 : special.last;
};
const sheetOf = (kind: SpecialPageKind) =>
  kind === "cover" ? !!reportProperties.value.fullPageCover : kind === "last" ? !!reportProperties.value.fullPageLast : false;

const openDesignChooser = (kind: SpecialPageKind, mode: "add" | "replace", pageIndex: number) => {
  // A new cover / last page fills the sheet by default; a page's design keeps its setting
  const sheet = kind === "contents" ? false : mode === "add" ? true : sheetOf(kind);
  // Pages already there change to match (ticked); missing ones are only offered
  const match = (["cover", "contents", "last"] as const).filter((k) => k !== kind && hasSpecialPage(k));
  Object.assign(designChooser, { visible: true, kind, mode, pageIndex, sheet, match });
};

// The other special pages the chooser offers to match: each with whether it exists
const chooserMatchPages = computed(() =>
  (["cover", "contents", "last"] as const)
    .filter((k) => k !== designChooser.kind)
    .map((kind) => ({ kind, exists: hasSpecialPage(kind) })),
);

// The area designs are made for: the whole sheet, or the printable page
const designContext = (sheet: boolean): FrameTemplateContext =>
  sheet
    ? {
        ...getFrameTemplateContext(),
        availableWidth: paperWidth.value,
        availableHeight: paperHeight.value,
        // Text and logos keep clear of the paper's edge
        inset: Math.max(24, reportProperties.value.leftMargin || 0, reportProperties.value.topMargin || 0),
      }
    : getFrameTemplateContext();

const DESIGN_LISTS: Record<SpecialPageKind, readonly string[]> = {
  cover: COVER_DESIGN_TYPES,
  contents: CONTENTS_DESIGN_TYPES,
  last: LAST_DESIGN_TYPES,
};

// The designs, drawn for this report's page; those matching the report's
// other pages' designs first, marked with the pages they match
const chooserDesigns = computed(() => {
  if (!designChooser.visible) return [];
  const kind = designChooser.kind;
  const others = Object.entries(reportProperties.value.pageDesigns ?? {}).filter(
    ([k, id]) => k !== kind && id && hasSpecialPage(k as SpecialPageKind),
  ) as [SpecialPageKind, string][];
  const designs = DESIGN_LISTS[kind]
    .map((id) => ({
      id,
      elements: designElements(id, kind !== "contents" && designChooser.sheet),
      matches: others.filter(([, other]) => matchingDesign(other, kind) === id).map(([k]) => k),
    }))
    // Designs with a picture (a photo or logo spot) hidden while pictures are
    .filter((design) => SHOW_IMAGE_ELEMENT || !containsPicture(design.elements));
  return [...designs.filter((d) => d.matches.length), ...designs.filter((d) => !d.matches.length)];
});

const designElements = (id: string, sheet: boolean): DesignElement[] => {
  const ctx = designContext(sheet);
  if (isCoverDesignType(id)) return buildCoverDesign(id, ctx);
  if (isLastDesignType(id)) return buildLastDesign(id, ctx);
  if ((CONTENTS_DESIGN_TYPES as readonly string[]).includes(id)) {
    return buildContentsDesign(id as ContentsDesignType, ctx);
  }
  return [];
};

// A design tile from the library: the cover design goes on the cover page, a
// contents design on the contents page it was dropped on (else the first one);
// the page is added when there is none, and its content replaced after asking
const applyDesignFromLibrary = (id: string, pageIndex?: number) => {
  const props = reportProperties.value;
  const { cover, contents } = specialPages(props);
  if (isCoverDesignType(id)) {
    Object.assign(designChooser, {
      kind: "cover",
      mode: cover ? "replace" : "add",
      pageIndex: 0,
      sheet: cover ? !!props.fullPageCover : true,
      match: [],
    });
  } else {
    const onContents = pageIndex !== undefined && pageKind(props, pageIndex) === "contents";
    const firstContents = cover ? 1 : 0;
    Object.assign(designChooser, {
      kind: "contents",
      mode: contents ? "replace" : "add",
      pageIndex: onContents ? pageIndex : firstContents,
      sheet: false,
      match: [],
    });
  }
  applyChosenDesign(id);
};

// The pages of a special kind (every contents page, or the cover / last page)
const pagesOfKind = (kind: SpecialPageKind): number[] => {
  const special = specialPages(reportProperties.value);
  if (kind === "cover") return special.cover ? [0] : [];
  if (kind === "last") return special.last ? [special.lastIndex] : [];
  const first = special.cover ? 1 : 0;
  return Array.from({ length: special.contents }, (_, i) => first + i);
};

// A design put on one kind of special page: the page added with it ("add") or
// its content replaced. Contents pages all share one design. No undo step,
// no question (the caller does both). Returns whether the section numbers changed.
const putDesign = (kind: SpecialPageKind, mode: "add" | "replace", pageIndex: number, id: string, sheet: boolean): boolean => {
  const props = reportProperties.value;
  const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
  if (!detail) return false;
  const allContents = kind === "contents" && mode === "replace";
  const indexes = mode === "replace" ? (kind === "contents" ? pagesOfKind("contents") : [pageIndex]) : [];
  const onPage = detail.elements.filter((el) => indexes.includes(el.pageIndex ?? 0));
  let page = pageIndex;
  if (mode === "add") {
    const { contents, count } = specialPages(props);
    if (kind === "cover") {
      insertEmptyPage(0);
      props.coverPage = true;
      page = 0;
    } else if (kind === "contents") {
      insertEmptyPage(count);
      props.contentsPages = contents + 1;
      page = count;
    } else {
      page = totalPages.value;
      insertEmptyPage(page);
      props.lastPage = true;
    }
  }
  // The rows of the Table of Contents being replaced, kept in the new design
  const oldLists = onPage.filter((el): el is ContentsListElement => el.type === "contentsList");
  const oldFirst = oldLists.find((l) => !l.list.continues || !oldLists.some((o) => o.uuid === l.list.continues));
  const keptRows = oldFirst && allContents ? listChain(detail.elements, oldFirst).flatMap((l) => l.list.entries) : [];
  // What the kept Table of Contents brings along besides its rows
  let kept: ContentsListElement["list"] | null = oldFirst && allContents ? oldFirst.list : null;
  if (mode === "replace") {
    detail.elements = detail.elements.filter((el) => !indexes.includes(el.pageIndex ?? 0));
  }
  // One Table of Contents per template: a contents design takes over the one
  // on a normal page (moved here with its rows and choices)
  // (every contents design has a Table of Contents; Blank has none)
  if (kind === "contents" && id !== "blank" && !kept) {
    const taken = takeTableOfContents(detail.elements);
    if (taken) {
      kept = taken;
      keptRows.push(...taken.entries);
    }
  }
  const keptFollow = !!kept?.follow;
  if (kind === "cover") {
    if (sheet) props.fullPageCover = true;
    else delete props.fullPageCover;
  }
  if (kind === "last") {
    if (sheet) props.fullPageLast = true;
    else delete props.fullPageLast;
  }
  // The design each page has, so the picker can offer the matching ones
  if (id === "blank") forgetPageDesign(kind);
  else props.pageDesigns = { ...props.pageDesigns, [kind]: id };
  const design = designElements(id, sheet);
  const designFirst = design.find((el): el is ContentsListElement => el.type === "contentsList" && !el.list.continues);
  if (kept && designFirst) {
    if (keptFollow) designFirst.list.follow = true;
    else delete designFirst.list.follow;
    designFirst.list.entries = keptRows.map((e) => ({ ...e }));
    // Its tables, hidden rows, moved table rows and "Sections only"
    const l = designFirst.list;
    const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
    if (kept.tables) l.tables = copy(kept.tables);
    else delete l.tables;
    if (kept.adjust) l.adjust = copy(kept.adjust);
    else delete l.adjust;
    if (kept.sectionsOnly) l.sectionsOnly = true;
    else delete l.sectionsOnly;
    if (kept.ownNumbers) l.ownNumbers = true;
    else delete l.ownNumbers;
  }
  // The design's numbering becomes the report's: section numbers (shared with
  // the Section Headings), no text before / after beyond the design's word;
  // sub-sections come with the design's list
  let numbersChanged = false;
  if (kind === "contents" && designFirst) {
    const l = designFirst.list;
    const before = JSON.stringify(headingNumbering(props));
    props.headingNumbers =
      l.sectionStyle === "word"
        ? { style: "word", word: l.sectionWord ?? "SECTION" }
        : { style: l.sectionStyle ?? "1." };
    numbersChanged = JSON.stringify(headingNumbering(props)) !== before && sectionHeadings(bands.value, props).length > 0;
  }
  (mode === "add" ? [page] : indexes).forEach((p, n) => {
    for (const element of design) {
      // Later contents pages: a copy, its lists carrying on the first page's list
      const placed = n === 0 ? element : (JSON.parse(JSON.stringify(element)) as DesignElement);
      if (n > 0) {
        refreshUuids(placed);
        if (placed.type === "contentsList" && designFirst) {
          placed.list.continues = designFirst.uuid;
          placed.list.entries = [];
        }
      }
      placed.pageIndex = p;
      detail.elements.push(placed);
    }
  });
  return numbersChanged;
};

// A design (or "blank") chosen: the page is added with it, or its content is
// replaced by it (after asking, when it has content); the pages ticked to
// match get the matching design too. One undo step.
const applyChosenDesign = async (id: string) => {
  const { kind, mode, pageIndex } = designChooser;
  const sheet = kind !== "contents" && designChooser.sheet;
  designChooser.visible = false;
  const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
  if (!detail) return;
  // The matching designs of the pages ticked (a design without a partner for a page leaves it as it is)
  const matches = id === "blank" ? [] : designChooser.match
    .map((k) => ({ kind: k, id: matchingDesign(id, k) }))
    .filter((m): m is { kind: SpecialPageKind; id: string } => !!m.id);
  // Pages whose content would be replaced: one question for all of them
  const replaced = [
    ...(mode === "replace" ? (kind === "contents" ? pagesOfKind("contents") : [pageIndex]) : []),
    ...matches.flatMap((m) => pagesOfKind(m.kind)),
  ];
  const hasContent = detail.elements.some((el) => replaced.includes(el.pageIndex ?? 0));
  if (hasContent && !aiDriven) {
    const several = matches.some((m) => hasSpecialPage(m.kind));
    const allContents = kind === "contents" && mode === "replace";
    const ok = await askConfirm(
      t(several ? "pageDesigns.replaceMatchingTitle" : allContents ? "pageDesigns.replaceContentsTitle" : "pageDesigns.replaceTitle"),
      t(several ? "pageDesigns.replaceMatchingMessage" : allContents ? "pageDesigns.replaceContentsMessage" : "pageDesigns.replaceMessage"),
    );
    if (!ok) return;
  }
  recordPageStep();
  let numbersChanged = putDesign(kind, mode, pageIndex, id, sheet);
  // The cover first, the last page last: each page found again after the one before was added
  const order: SpecialPageKind[] = ["cover", "contents", "last"];
  for (const m of [...matches].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
    const exists = hasSpecialPage(m.kind);
    const at = exists ? pagesOfKind(m.kind)[0]! : 0;
    const matchSheet = m.kind === "contents" ? false : exists ? sheetOf(m.kind) : sheet;
    if (putDesign(m.kind, exists ? "replace" : "add", at, m.id, matchSheet)) numbersChanged = true;
  }
  selectedElement.value = null;
  selectedElements.value = [];
  const allContents = kind === "contents" && mode === "replace";
  notification.success(
    matches.length
      ? t("pageDesigns.appliedMatching", { pages: [kind, ...matches.map((m) => m.kind)].map((k) => t(`pageDesigns.pageNames.${k}`)).join(", ") })
      : mode === "replace"
        ? t(allContents && pagesOfKind("contents").length > 1 ? "pageDesigns.appliedAllContents" : "pageDesigns.applied")
        : t(`specialPages.${kind}Added`),
  );
  // The Section Headings on the pages now number like the design: say so
  if (numbersChanged) {
    const n = headingNumbering(reportProperties.value);
    notification.info(
      t("pageDesigns.numbersNow", { sample: [1, 2, 3].map((i) => headingNumberText(n, i)).join(", ") }),
    );
  }
  updateJRXML();
};

// ---- Contents list: "Fill from my section headings" ----

// Fills the selected list (and the lists carrying it on) with every Section
// Heading and Sub-heading; when they don't fit, new contents pages carry the
// list on. One undo step.
const fillContentsList = async () => {
  const sel = selectedElement.value;
  const detailIndex = bands.value.findIndex((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
  const detail = bands.value[detailIndex];
  if (!sel || !detail || sel.bandIndex !== detailIndex || sel.parentFrameIndex !== undefined) {
    notification.warning(t("contentsList.onlyOnPages"));
    return;
  }
  const picked = detail.elements[sel.elementIndex];
  if (picked?.type !== "contentsList") return;
  const props = reportProperties.value;
  const entries = collectHeadings(bands.value, props);
  if (!entries.length) {
    notification.warning(t("contentsList.noHeadings"));
    return;
  }
  const lists = () => detail.elements.filter((e): e is ContentsListElement => e.type === "contentsList");
  const first =
    (picked.list.continues && lists().find((l) => l.uuid === picked.list.continues)) || picked;
  const chain = [
    first,
    ...lists()
      .filter((l) => l.list.continues === first.uuid)
      .sort((a, b) => (a.pageIndex ?? 0) - (b.pageIndex ?? 0) || a.x - b.x),
  ];
  // Rows already there are kept unless the user chooses to replace them; new
  // rows always go at the end (the user drags them into place)
  const existing = chain.flatMap((l) => l.list.entries.map((e) => ({ ...e })));
  const rowKey = (e: { level: number; title: string }) => `${e.level}|${e.title.trim().toLowerCase()}`;
  const known = new Set(existing.map(rowKey));
  const fresh = entries.filter((e) => !known.has(rowKey(e)));
  let mode: FillMode = "replace";
  if (existing.length) {
    const chosen = await askFillMode(existing.length, entries.length, fresh.length);
    if (!chosen) return;
    mode = chosen;
  }
  const added = entriesFor(first.list, mode === "new" ? fresh : entries);
  if (mode === "new" && !added.length) return;
  saveStateToHistory();
  const capacity = (l: ContentsListElement) =>
    rowsThatFit(l.list, bandAreaHeight(detailIndex, l.pageIndex) - l.y);
  const rest = mode === "replace" ? added : [...existing, ...added];
  for (const l of chain) {
    l.list.entries = rest.splice(0, Math.min(capacity(l), rest.length));
    syncContentsListSize(l);
  }
  // More than fits: new contents pages, each with a copy of the list
  let addedPages = 0;
  while (rest.length && pageKind(props, first.pageIndex) === "contents") {
    const { contents, count } = specialPages(props);
    insertEmptyPage(count);
    props.contentsPages = contents + 1;
    addedPages++;
    const copy: ContentsListElement = {
      ...JSON.parse(JSON.stringify(first)),
      uuid: crypto.randomUUID(),
      pageIndex: count,
    };
    copy.list.continues = first.uuid;
    copy.list.entries = rest.splice(0, Math.min(capacity(copy), rest.length));
    syncContentsListSize(copy);
    detail.elements.push(copy);
  }
  // Lists on later pages left empty are removed (a second column stays)
  detail.elements = detail.elements.filter(
    (e) =>
      !(
        e.type === "contentsList" &&
        e.list.continues === first.uuid &&
        !e.list.entries.length &&
        e.pageIndex !== first.pageIndex
      ),
  );
  const index = detail.elements.findIndex((e) => e.uuid === picked.uuid);
  if (index !== -1) selectElement(detailIndex, index);
  if (rest.length) notification.warning(t("contentsList.notAllFit", { n: rest.length }, rest.length));
  else
    notification.success(
      addedPages
        ? t("contentsList.filledMore", { n: added.length, pages: addedPages }, addedPages)
        : t(mode === "replace" ? "contentsList.filled" : "contentsList.filledAdded", { n: added.length }, added.length),
    );
  updateJRXML();
};

// One undo step each; normal pages always follow the cover and contents pages
const handlePageAction = (action: PageAction, pageIndex: number) => {
  const props = reportProperties.value;
  const { cover, contents, count, last } = specialPages(props);
  const normalPages = normalPagesEnd(props, totalPages.value) - count;
  // Turning the only normal page into a cover / contents page adds one after it
  const keepANormalPage = () => {
    if (normalPages <= 1) pageCount.value = totalPages.value + 1;
  };
  switch (action) {
    // The template's watermark (any page's ⋯ menu): selected (its settings
    // open), or added when there is none
    case "watermark": {
      const existing = findWatermark(bands.value);
      if (existing) selectElement(existing.bandIndex, existing.elementIndex);
      else addWatermark();
      return;
    }
    case "addCover":
      if (cover) return;
      openDesignChooser("cover", "add", 0);
      return;
    case "makeCover": {
      if (cover || contents || pageIndex !== 0) return;
      const problem = specialProblemOnPage(0, "cover");
      if (problem) return warnSpecialPageProblem(problem);
      recordPageStep();
      keepANormalPage();
      props.coverPage = true;
      notification.success(t("specialPages.coverMade"));
      break;
    }
    case "coverToNormal":
      if (!cover || contents) return;
      recordPageStep();
      // A whole-sheet cover's content is fitted inside the margins
      if (props.fullPageCover) {
        const from = specialPageArea(props, 0)!;
        delete props.fullPageCover;
        const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
        scaleElementsToArea(
          (detail?.elements ?? []).filter((el) => (el.pageIndex ?? 0) === 0),
          from,
          specialPageArea(props, 0)!,
        );
      }
      props.coverPage = false;
      forgetPageDesign("cover");
      notification.info(t("specialPages.madeNormal"));
      break;
    case "addContents":
      // More contents pages take the last one's design; the first one asks
      if (contents) addContentsPageLikeLast();
      else openDesignChooser("contents", "add", count);
      return;
    case "wholeSheet":
    case "keepMargins": {
      // The cover or the last page: edge to edge, or inside the margins
      const sheet = action === "wholeSheet";
      const kind = pageKind(props, pageIndex);
      if (kind !== "cover" && kind !== "last") return;
      const key = kind === "cover" ? "fullPageCover" : "fullPageLast";
      if (!!props[key] === sheet) return;
      recordPageStep();
      // The page's content is fitted to its new area: the design keeps its
      // layout, nothing has to be resized by hand
      const from = specialPageArea(props, pageIndex)!;
      if (sheet) props[key] = true;
      else delete props[key];
      const to = specialPageArea(props, pageIndex)!;
      const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
      scaleElementsToArea(
        (detail?.elements ?? []).filter((el) => (el.pageIndex ?? 0) === pageIndex),
        from,
        to,
      );
      notification.info(
        t(kind === "cover"
          ? sheet ? "specialPages.wholeSheetOn" : "specialPages.wholeSheetOff"
          : sheet ? "specialPages.lastWholeSheetOn" : "specialPages.lastWholeSheetOff"),
      );
      break;
    }
    case "addLast":
      if (last) return;
      openDesignChooser("last", "add", totalPages.value);
      return;
    case "makeLast": {
      // The final page of a report without a last page
      if (last || pageIndex !== totalPages.value - 1 || pageKind(props, pageIndex) !== "normal") return;
      const problem = specialProblemOnPage(pageIndex, "last");
      if (problem) return warnSpecialPageProblem(problem);
      recordPageStep();
      // The only normal page: an empty one goes in front of it
      if (normalPages <= 1) insertEmptyPage(pageIndex);
      props.lastPage = true;
      notification.success(t("specialPages.lastMade"));
      break;
    }
    case "lastToNormal": {
      if (!last) return;
      recordPageStep();
      const lastIndex = totalPages.value - 1;
      // A whole-sheet last page's content is fitted inside the margins
      if (props.fullPageLast) {
        const from = specialPageArea(props, lastIndex)!;
        delete props.fullPageLast;
        const detail = bands.value.find((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
        scaleElementsToArea(
          (detail?.elements ?? []).filter((el) => (el.pageIndex ?? 0) === lastIndex),
          from,
          specialPageArea(props, lastIndex)!,
        );
      }
      props.lastPage = false;
      forgetPageDesign("last");
      notification.info(t("specialPages.madeNormal"));
      break;
    }
    case "addToc": {
      // A Table of Contents on this contents page (the canvas offers it when the page has none)
      const detailIndex = bands.value.findIndex((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
      if (detailIndex === -1) return;
      lastClickedBandIndex.value = detailIndex;
      lastClickedPageIndex.value = pageIndex;
      // One per template: the one on a normal page moves here
      const holder = contentsHolder();
      const existing = holder ? findTableOfContents(holder.elements) : null;
      if (holder && existing) {
        saveStateToHistory();
        const list = takeTableOfContents(holder.elements)!;
        const area = specialPageArea(props, pageIndex);
        existing.list = list;
        existing.pageIndex = pageIndex;
        existing.x = Math.max(0, Math.round(((area?.width ?? existing.width) - existing.width) / 2));
        existing.y = 40;
        bands.value[detailIndex]!.elements.push(existing);
        updateJRXML();
        if (existing.uuid) selectionStore.revealUuid = existing.uuid;
        notification.info(t("specialPages.contentsMovedHere"));
        return;
      }
      addReportPart(CONTENTS_TILE_TYPE);
      return;
    }
    case "chooseDesign": {
      const kind = pageKind(props, pageIndex);
      if (kind === "normal") return;
      openDesignChooser(kind, "replace", pageIndex);
      return;
    }
    case "makeContents": {
      if (pageIndex !== count) return;
      const problem = specialProblemOnPage(pageIndex, "contents");
      if (problem) return warnSpecialPageProblem(problem);
      recordPageStep();
      keepANormalPage();
      props.contentsPages = contents + 1;
      notification.success(t("specialPages.contentsMade"));
      break;
    }
    case "contentsToNormal":
      if (!contents || pageIndex !== count - 1) return;
      recordPageStep();
      props.contentsPages = contents - 1;
      if (contents <= 1) forgetPageDesign("contents");
      notification.info(t("specialPages.madeNormal"));
      break;
  }
  updateJRXML();
};

// The AI assistant's page tools (mcp/handlers.ts): the same page actions, as
// part of the AI's undo step, without the confirm (the AI asks the user first).
// Returns why it can't be done, or null.
const runPageTool = async (request: PageToolRequest): Promise<string | null> => {
  const props = reportProperties.value;
  const { cover, contents, count } = specialPages(props);
  const problemText = (problem: SpecialPageProblem) => t(`specialPages.notAllowed.${problem}`);
  aiDriven = true;
  try {
    switch (request.action) {
      case "addCover":
        if (cover) return "The report already has a cover page (page 1); give it another design with change_page_design";
        Object.assign(designChooser, { kind: "cover", mode: "add", pageIndex: 0, sheet: request.wholeSheet, match: [] });
        await applyChosenDesign(request.design);
        return null;
      case "addLast":
        if (specialPages(props).last) return `The report already has a last page (page ${totalPages.value}); give it another design with change_page_design`;
        Object.assign(designChooser, { kind: "last", mode: "add", pageIndex: totalPages.value, sheet: request.wholeSheet, match: [] });
        await applyChosenDesign(request.design);
        return null;
      case "addContents":
        // More contents pages take the last one's design (one Table of Contents over them)
        if (contents) {
          addContentsPageLikeLast();
          return null;
        }
        Object.assign(designChooser, { kind: "contents", mode: "add", pageIndex: count, sheet: false, match: [] });
        await applyChosenDesign(request.design);
        return null;
      case "changeDesign": {
        const kind = pageKind(props, request.page);
        if (request.page >= totalPages.value) return `The report has ${totalPages.value} page(s)`;
        if (kind === "normal") return `Page ${request.page + 1} is a normal page; designs are for the cover, contents and last pages`;
        const list = { cover: COVER_DESIGN_TYPES, contents: CONTENTS_DESIGN_TYPES, last: LAST_DESIGN_TYPES }[kind] as readonly string[];
        if (request.design !== "blank" && !list.includes(request.design)) return `Page ${request.page + 1} is the ${kind} page: use one of its designs (${list.join(", ")})`;
        const sheet = kind !== "contents" && (request.wholeSheet ?? sheetOf(kind));
        Object.assign(designChooser, { kind, mode: "replace", pageIndex: request.page, sheet, match: [] });
        await applyChosenDesign(request.design);
        return null;
      }
      case "setKind": {
        const { page, kind } = request;
        const now = pageKind(props, page);
        if (page >= totalPages.value) return `The report has ${totalPages.value} page(s)`;
        if (now === kind) return `Page ${page + 1} is already a ${kind} page`;
        if (kind === "cover") {
          if (page !== 0 || cover || contents) return "Only page 1 of a report without a cover or contents pages can become the cover (add_cover_page adds one in front)";
          const problem = specialProblemOnPage(0, "cover");
          if (problem) return problemText(problem);
          handlePageAction("makeCover", 0);
        } else if (kind === "contents") {
          if (page !== count) return `Only the first normal page (page ${count + 1}) can become a contents page (add_contents_page adds one)`;
          const problem = specialProblemOnPage(page, "contents");
          if (problem) return problemText(problem);
          handlePageAction("makeContents", page);
        } else if (kind === "last") {
          if (specialPages(props).last || page !== totalPages.value - 1) return `Only the final page (page ${totalPages.value}) of a report without a last page can become the last page (add_last_page adds one)`;
          const problem = specialProblemOnPage(page, "last");
          if (problem) return problemText(problem);
          handlePageAction("makeLast", page);
        } else if (now === "last") {
          handlePageAction("lastToNormal", page);
        } else if (now === "cover") {
          if (contents) return "Turn the contents pages into normal pages first (the last one first)";
          handlePageAction("coverToNormal", 0);
        } else {
          if (page !== count - 1) return `Only the last contents page (page ${count}) can become a normal page`;
          handlePageAction("contentsToNormal", page);
        }
        return null;
      }
      case "wholeSheet": {
        const special = specialPages(props);
        if (request.page === "last") {
          if (!special.last) return "The report has no last page";
          handlePageAction(request.on ? "wholeSheet" : "keepMargins", special.lastIndex);
          return null;
        }
        if (!cover) return "The report has no cover page";
        handlePageAction(request.on ? "wholeSheet" : "keepMargins", 0);
        return null;
      }
      case "deletePage": {
        const kind = pageKind(props, request.page);
        if (request.page >= totalPages.value) return `The report has ${totalPages.value} page(s)`;
        if (kind === "normal" && normalPagesEnd(props, totalPages.value) - count <= 1) return t("specialPages.lastNormalPage");
        deletePage(request.page);
        return null;
      }
    }
  } finally {
    aiDriven = false;
  }
};

// All possible band types
const allBandTypes = ALL_CONFIGURABLE_BANDS;






// How much of the header fits the window: 0 = everything with labels; each
// step turns labels into icons or moves tools into the More menu
// (1: Download label · 2: Snap / bottom panel / Help labels · 3: the Page
// label, zoom, bottom panel, snap → More · 4: Page, Download → More ·
// 5: undo/redo → More, File / Preview as icons · 6: logo hidden). Works down to a 300px wide window. The widths
// are a first guess; if the header still overflows (longer Malay labels, a
// long project code, a long report name…), the next step is taken until it fits.
const HEADER_TIER_WIDTHS = [1500, 1320, 1140, 900, 680, 440];
const MAX_HEADER_TIER = HEADER_TIER_WIDTHS.length;
const headerRef = ref<HTMLElement | null>(null);
const headerTier = ref(0);
// The header, or one of its two groups (the left tools can slide under the
// buttons on the right without the header itself getting wider)
const headerOverflows = () => {
  const header = headerRef.value;
  if (!header) return false;
  return [header, ...Array.from(header.children)].some(
    (el) => el.scrollWidth > el.clientWidth + 1,
  );
};
let fittingHeader = false;
const fitHeader = async () => {
  if (fittingHeader) return;
  fittingHeader = true;
  try {
    headerTier.value = HEADER_TIER_WIDTHS.filter((width) => window.innerWidth < width).length;
    await nextTick();
    while (headerOverflows() && headerTier.value < MAX_HEADER_TIER) {
      headerTier.value++;
      await nextTick();
    }
  } finally {
    fittingHeader = false;
  }
};
window.addEventListener("resize", fitHeader);
onUnmounted(() => window.removeEventListener("resize", fitHeader));
onMounted(fitHeader);
watch(locale, () => nextTick(fitHeader));
// A longer name can need a more compact header (a shorter one, a roomier one)
watch(headerFileName, () => nextTick(fitHeader));






// Context menu state
const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  type: "element" as "element" | "canvas",
  // Something was copied (Paste greyed out otherwise)
  canPaste: false,
});


// Element-created event handler
const handleElementCreated = (
  element: DesignElement,
  bandIndex: number,
  elementIndex: number,
  parentFrameIndex?: number,
) => {
  // Fire the element-created event, providing the necessary parameters
  console.log("Element created:", {
    element,
    bandIndex,
    elementIndex,
    parentFrameIndex,
    position: {
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
    },
  });

  // Additional post-creation handling logic can be added here
  // e.g. perform type-specific initialization based on the element type
  switch (element.type) {
    case "textField":
      // Initialization logic for text field elements
      break;
    // Initialization logic for other element types
  }
};


// Out-of-bounds elements
const outOfBoundsElements = ref<
  Array<{ bandIndex: number; elementIndex: number; element: DesignElement }>
>([]);

// Boundary detection composable
const {
  boundaryState: boundaryDetectionState,
  checkAllElements: checkAllBoundaryElements,
  autoFixElement: autoFixBoundaryElement,
  autoFixAllElements: autoFixAllBoundaryElements,
  getViolationSummary: boundaryViolationSummary,
} = useBoundaryDetection({ tolerance: 5, realtime: true });

// Alignment system composable
const {
  activeGuides: activeAlignmentGuides,
  calculateAlignment,
  calculateDistribution,
  alignElements,
} = useAlignmentSystem();

// Drag feedback composable
const {
  feedback: dragFeedback,
  updateDroppableZones,
  startDrag: startDragFeedback,
  stopDrag: stopDragFeedback,
} = useDragFeedback();

// Check for and update out-of-bounds elements
function updateOutOfBoundsElements() {
  // Safety check to ensure bands and reportProperties have been initialized
  if (!bands.value || !reportProperties.value) {
    console.warn(
      "bands or reportProperties not initialized, skipping boundary check",
    );
    return;
  }

  // Get all out-of-bounds elements (keep the original format for DesignerCanvas)
  const outOfBounds = getOutOfBoundsElements(
    bands.value,
    reportProperties.value,
  );
  outOfBoundsElements.value = outOfBounds;

  // Also run detailed boundary detection via the composable
  checkAllBoundaryElements(
    bands.value,
    reportProperties.value.pageWidth,
    reportProperties.value,
  );

  if (outOfBounds.length > 0) {
    console.warn(
      `Found ${outOfBounds.length} out-of-bounds element(s):`,
      outOfBounds,
    );
  }
}

// Get the actual data for the currently selected elements
function getSelectedElementsData() {
  const result: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    bandIndex: number;
    elementIndex: number;
  }> = [];
  for (const sel of selectedElements.value) {
    const band = bands.value[sel.bandIndex];
    if (band && band.elements[sel.elementIndex]) {
      const el = band.elements[sel.elementIndex];
      if (!el) continue;
      result.push({
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        bandIndex: sel.bandIndex,
        elementIndex: sel.elementIndex,
      });
    }
  }
  return result;
}

// Multi-select alignment operation
function handleMultiAlign(
  direction: "left" | "center" | "right" | "top" | "middle" | "bottom",
) {
  const elementsData = getSelectedElementsData();
  if (elementsData.length < 2) return;
  saveStateToHistory();
  const newPositions = alignElements(elementsData, direction);
  newPositions.forEach((pos, i) => {
    const sel = selectedElements.value[i];
    if (!sel) return;
    const band = bands.value[sel.bandIndex];
    const el = band?.elements[sel.elementIndex];
    if (el) {
      el.x = Math.round(pos.x);
      el.y = Math.round(pos.y);
    }
  });
  updateJRXML();
}

// Multi-select distribution operation
function handleMultiDistribute(direction: "horizontal" | "vertical") {
  const elementsData = getSelectedElementsData();
  if (elementsData.length < 3) return;
  saveStateToHistory();
  const newPositions = calculateDistribution(elementsData, direction);
  newPositions.forEach((pos, i) => {
    const sel = selectedElements.value[i];
    if (!sel) return;
    const band = bands.value[sel.bandIndex];
    const el = band?.elements[sel.elementIndex];
    if (el) {
      el.x = Math.round(pos.x);
      el.y = Math.round(pos.y);
    }
  });
  updateJRXML();
}

// Multi-select resize operation
function handleMultiResize(type: "sameWidth" | "sameHeight" | "sameSize") {
  const elementsData = getSelectedElementsData();
  if (elementsData.length < 2) return;
  saveStateToHistory();

  if (type === "sameWidth" || type === "sameSize") {
    const maxWidth = Math.max(...elementsData.map((e) => e.width));
    elementsData.forEach((_, i) => {
      const sel = selectedElements.value[i];
      if (!sel) return;
      const band = bands.value[sel.bandIndex];
      const el = band?.elements[sel.elementIndex];
      if (el) {
        el.width = maxWidth;
      }
    });
  }
  if (type === "sameHeight" || type === "sameSize") {
    const maxHeight = Math.max(...elementsData.map((e) => e.height));
    elementsData.forEach((_, i) => {
      const sel = selectedElements.value[i];
      if (!sel) return;
      const band = bands.value[sel.bandIndex];
      const el = band?.elements[sel.elementIndex];
      if (el) {
        el.height = maxHeight;
      }
    });
  }
  updateJRXML();
}

// Undo/redo restore the model; the JRXML is rewritten after each
// Whether there was a step to undo / redo
const undo = () => restoreKeepingSelection(reportStore.undo);
const redo = () => restoreKeepingSelection(reportStore.redo);

// The selection is kept by place (band, index), and a restored report can
// have other elements there (Bring to front undone): it follows the selected
// elements by uuid, and drops those that are gone, so the panel and Delete
// never act on another element
function restoreKeepingSelection(restore: () => boolean): boolean {
  const editingUuid = editingElement.value ? elementAtLocation(editingElement.value)?.uuid : undefined;
  if (!restore()) return false;
  const follow = (sel: { uuid?: string }) => {
    const loc = sel.uuid ? findElementByUuid(sel.uuid) : null;
    return loc ? { ...loc, uuid: sel.uuid } : null;
  };
  const many = selectedElements.value.map(follow).filter((s) => s !== null);
  const one = selectedElement.value ? follow(selectedElement.value) : null;
  selectedElements.value = many;
  selectedElement.value = one ?? many[many.length - 1] ?? null;
  editingElement.value = editingUuid ? findElementByUuid(editingUuid) : null;
  updateJRXML();
  return true;
}

// A drag or resize is in progress (editor store)
const { isDraggingOrResizing } = storeToRefs(editorStore);

// Add a new parameter
// Removed the unused parameter management function

// Selection state (selection store)
const { selectedBandIndex, selectedElement, selectedElements, editingElement } = storeToRefs(selectionStore);


// Report design area focus state
// The page area has the keyboard (editor store)
const { isDesignAreaFocused } = storeToRefs(editorStore);

// Set focus on the design area
const setDesignAreaFocused = () => {
  isDesignAreaFocused.value = true;
};

// Remove focus from the design area
const removeDesignAreaFocused = () => {
  isDesignAreaFocused.value = false;
};

// Computed properties

// Detail takes the page height the other bands leave (report store, which
// also refits it when the page size, margins or band heights change)
const ensureBandsFitPage = () => reportStore.fitBandsToPage();
// Zoom (editor store)
const { zoomLevel } = storeToRefs(editorStore);
const { resetZoom, calculateOptimalZoom, handleZoomChange, zoomIn, zoomOut } = editorStore;

// Function to set the zoom level
const setZoomLevel = (newZoom: number) => {
  zoomLevel.value = newZoom;
};
// The selected element; an item inside a box is looked up inside that box
const currentElement = computed(() => {
  const selection = selectedElement.value;
  if (selection && bands.value && Array.isArray(bands.value)) {
    const band = bands.value[selection.bandIndex];
    if (band && band.elements && Array.isArray(band.elements)) {
      if (selection.parentFrameIndex !== undefined) {
        const box = band.elements[selection.parentFrameIndex] as FrameElement | undefined;
        return box?.type === "frame" ? (box.elements?.[selection.elementIndex] ?? null) : null;
      }
      return band.elements[selection.elementIndex];
    }
  }
  return null;
});

// Ruler marks: numbered from the margins, so they read the same as element X/Y
const horizontalRulerMarks = computed(() =>
  buildRulerMarks(
    paperWidth.value,
    reportProperties.value.leftMargin,
    reportProperties.value.rightMargin,
  ),
);
const horizontalRulerTicks = computed(() => horizontalRulerMarks.value.ticks);
const horizontalRulerLabels = computed(() => horizontalRulerMarks.value.labels);

// One set of marks per page sheet; sheets are 32px apart on the canvas
const verticalRulerMarks = computed(() => {
  const height = paperHeight.value;
  const pageGap = 32;
  const ticks: RulerTick[] = [];
  const labels: RulerLabel[] = [];
  for (let p = 0; p < totalPages.value; p++) {
    const marks = buildRulerMarks(
      height,
      reportProperties.value.topMargin,
      reportProperties.value.bottomMargin,
      p * (height + pageGap),
    );
    ticks.push(...marks.ticks);
    labels.push(...marks.labels);
  }
  return { ticks, labels };
});
const verticalRulerTicks = computed(() => verticalRulerMarks.value.ticks);
const verticalRulerLabels = computed(() => verticalRulerMarks.value.labels);

// Drag-related state
const draggingInfo = ref<DraggingInfo | null>(null);
const highlightedBandIndex = ref<number | null>(null); // Index of the highlighted target band
// Snapping, grid and alignment guides (editor store)
const { enableSnapToGrid, enableSnapToAlignment, showGrid, alignmentLines } = storeToRefs(editorStore);
const { setAlignmentLines, clearAlignmentLines } = editorStore;

// How close (in screen pixels) an edge must come to another to align with it;
// in screen pixels so it feels the same at every zoom
const ALIGN_SNAP_SCREEN_PX = 6;

const printableWidth = computed(
  () =>
    paperWidth.value -
    (reportProperties.value?.leftMargin || 0) -
    (reportProperties.value?.rightMargin || 0),
);

// What a moving element can snap to, in its container's coordinates (its band,
// or its box for an item in a box: `offset` is then the box's position)
interface SnapContext {
  bandIndex: number;
  pageIndex: number;
  offset: { x: number; y: number };
  targets: SnapTargets;
  // The grid of the band on that page, as the canvas draws it
  grid: GridStep;
}

// The grid step of a band on a page: whole squares of about GRID_SIZE across
// its width and height (the sheet or printable page on a cover / contents page)
const gridStepFor = (bandIndex: number, pageIndex?: number): GridStep => {
  const band = bands.value[bandIndex];
  const area = band?.type === BAND_TYPE_CONSTANTS.DETAIL ? specialPageArea(reportProperties.value, pageIndex) : null;
  return sectionGridStep(area ? area.width : printableWidth.value, bandAreaHeight(bandIndex, pageIndex));
};

const buildSnapContext = (
  bandIndex: number,
  pageIndex: number,
  parentFrameIndex: number | undefined,
  moving: DesignElement,
): SnapContext => {
  const band = bands.value[bandIndex];
  const box =
    parentFrameIndex !== undefined
      ? (band?.elements[parentFrameIndex] as FrameElement | undefined)
      : undefined;
  const offset = box ? { x: box.x, y: box.y } : { x: 0, y: 0 };
  const width = printableWidth.value;
  const height = band?.height ?? 0;

  // Band coordinates; other bands share X but not Y (each band has its own top)
  const xs = [0, width / 2, width];
  const ys = [0, height / 2, height];
  const add = (r: SnapRect, sameBand: boolean) => {
    xs.push(r.x, r.x + r.width / 2, r.x + r.width);
    if (sameBand) ys.push(r.y, r.y + r.height / 2, r.y + r.height);
  };
  bands.value.forEach((b, i) => {
    if (b.type === BAND_TYPE_CONSTANTS.BACKGROUND) return;
    for (const el of b.elements ?? []) {
      // Moving element (and a moving box's own items) are not targets; nor is
      // the detail content of other pages
      if (el === moving) continue;
      if (b.type === BAND_TYPE_CONSTANTS.DETAIL && (el.pageIndex ?? 0) !== pageIndex) continue;
      add(el, i === bandIndex);
      if (el.type === "frame") {
        for (const child of (el as FrameElement).elements ?? []) {
          if (child === moving) continue;
          add({ ...child, x: el.x + child.x, y: el.y + child.y }, i === bandIndex);
        }
      }
    }
  });

  return {
    bandIndex,
    pageIndex,
    offset,
    grid: gridStepFor(bandIndex, pageIndex),
    targets: {
      x: [...new Set(xs)].map((v) => v - offset.x),
      y: [...new Set(ys)].map((v) => v - offset.y),
    },
  };
};

// Snap settings for one mouse move or drop; holding Ctrl/Cmd skips snapping
const getSnapOptions = (
  event: { ctrlKey?: boolean; metaKey?: boolean } | null,
  context: Pick<SnapContext, "grid" | "offset">,
): SnapOptions => {
  const bypass = !!(event?.ctrlKey || event?.metaKey);
  const offset = context.offset;
  return {
    grid: enableSnapToGrid.value && !bypass ? context.grid : null,
    threshold:
      enableSnapToAlignment.value && !bypass
        ? ALIGN_SNAP_SCREEN_PX / zoomLevel.value
        : null,
    gridOffsetX: offset.x,
    gridOffsetY: offset.y,
  };
};

// The most a band may grow to when something is dropped in it (its maximum
// setting and the room left on the page); Detail fills what is left
const getBandMaxHeight = (bandIndex: number): number => reportStore.bandMaxHeight(bandIndex);

// Height of a band's area on a page: a cover or contents page is the whole
// printable page; anything else is the band's own height
const bandAreaHeight = (bandIndex: number, pageIndex?: number): number => {
  const band = bands.value[bandIndex];
  if (!band) return 0;
  const area = band.type === BAND_TYPE_CONSTANTS.DETAIL ? specialPageArea(reportProperties.value, pageIndex) : null;
  return area ? area.height : band.height;
};

// Where an element would end up if dropped in a band (see planBandFit)
const planDropInBand = (
  bandIndex: number,
  element: { y: number; height: number; pageIndex?: number },
): BandFitPlan => {
  const band = bands.value[bandIndex];
  const area = band?.type === BAND_TYPE_CONSTANTS.DETAIL ? specialPageArea(reportProperties.value, element.pageIndex) : null;
  if (area) return planBandFit(element, area.height, area.height);
  return planBandFit(
    element,
    bands.value[bandIndex]?.height ?? 0,
    getBandMaxHeight(bandIndex),
  );
};

// Put a dropped element in place, growing the band if the plan says so
const applyDropInBand = (
  bandIndex: number,
  element: DesignElement,
  plan: Exclude<BandFitPlan, { kind: "tooTall" }>,
) => {
  element.y = plan.y;
  const band = bands.value[bandIndex];
  if (plan.kind === "grow" && band) {
    band.height = plan.bandHeight;
    notification.info(
      t("editor.bandLimits.grewToFit", {
        band: getBandDisplayName(band.type),
        height: plan.bandHeight,
      }),
    );
  }
};

const warnTooTallForBand = (bandIndex: number, height: number, maxHeight: number) => {
  const band = bands.value[bandIndex];
  notification.warning(
    t("editor.bandLimits.tooTallForBand", {
      height: Math.round(height),
      band: band ? getBandDisplayName(band.type) : "",
      max: Math.round(maxHeight),
    }),
  );
};

// While dragging: the target band turns red when the element can't fit in it
const dropTargetBlocked = ref(false);

// Tiles whose item goes to the Background band wherever it is dropped
const isBackgroundTile = (type: string | undefined) => type === PAGE_BORDER_TYPE || type === WATERMARK_TYPE;

// While dragging the Page Border or Watermark tile over the page: the Background band is the target
const backgroundDropTarget = computed(
  () =>
    highlightedBandIndex.value !== null &&
    isBackgroundTile(draggedLibraryElement.value?.type),
);

// Whether an element at (x, y) in a band would land in one of its boxes
// What can be put in a box: not a box, a table or a typed table; a Table of
// Contents only on a normal page (on contents pages it carries on over the
// pages, which needs it on the page itself)
const canGoInBox = (element: { type: string }, pageIndex?: number): boolean => {
  if (["frame", "table", "customTable"].includes(element.type)) return false;
  if (element.type === "contentsList") {
    return pageIndex === undefined || pageKind(reportProperties.value, pageIndex) === "normal";
  }
  return true;
};

// (same rule as the drop: its centre is inside the box; boxes don't nest)
const isOverBox = (
  bandIndex: number,
  element: { type: string; width: number; height: number },
  x: number,
  y: number,
  pageIndex?: number,
) => {
  if (!canGoInBox(element, pageIndex)) return false;
  const cx = x + element.width / 2;
  const cy = y + element.height / 2;
  const band = bands.value[bandIndex];
  return (band?.elements ?? []).some(
    (el) =>
      el.type === "frame" &&
      // A Location holds only its map and address
      !isLocationElement(el) &&
      (band?.type !== BAND_TYPE_CONSTANTS.DETAIL || pageIndex === undefined || (el.pageIndex ?? 0) === pageIndex) &&
      cx >= el.x &&
      cx <= el.x + el.width &&
      cy >= el.y &&
      cy <= el.y + el.height,
  );
};

// Show the lines an element has snapped to (in band coordinates)
const showSnapGuides = (
  context: SnapContext,
  guides: SnapGuides,
  options: SnapOptions,
) => {
  if (options.threshold === null) {
    clearAlignmentLines();
    return;
  }
  setAlignmentLines({
    bandIndex: context.bandIndex,
    pageIndex: context.pageIndex,
    x: guides.x.map((v) => v + context.offset.x),
    y: guides.y.map((v) => v + context.offset.y),
  });
};
// Coordinate info shown while dragging
const dragCoordinates = ref<{
  x: number;
  y: number;
  visible: boolean;
  bandName: string;
}>({ x: 0, y: 0, visible: false, bandName: "" });
// Info shown while resizing a band's height
const resizingBandInfo = reactive({ visible: false, bandName: "", height: 0 });
// Expose it as a ref for template reactivity
const resizingBandInfoRef = ref(resizingBandInfo);
// Resize-related state
const resizingInfo = ref<{
  bandIndex: number;
  elementIndex: number;
  direction?: string;
  startX: number;
  startY: number;
  startElementX: number;
  startElementY: number;
  startWidth: number;
  startHeight: number;
  parentFrameIndex?: number;
  targetSheet?: HTMLElement;
  startLineDirection?: "TopDown" | "BottomUp";
} | null>(null);

// Tracks the last-clicked band
// The band last clicked (selection store); none yet: Detail
const { lastClickedBandIndex, lastClickedPageIndex } = storeToRefs(selectionStore);
// Where elements added from the library go: the last clicked band, or Detail
const insertBandIndex = (): number => {
  const last = lastClickedBandIndex.value;
  return last !== null && bands.value[last] ? last : bands.value.findIndex((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
};

// The page an element added by clicking a library tile goes on: the page last
// clicked or worked on, else the first normal page. A contents list prefers a
// contents page. Refused (with a message) when it can't go on that page.
const placeOnPage = (bandIndex: number, element: DesignElement): boolean => {
  if (bands.value[bandIndex]?.type !== BAND_TYPE_CONSTANTS.DETAIL) return true;
  const props = reportProperties.value;
  const { cover, contents, count } = specialPages(props);
  let page = lastClickedPageIndex.value;
  if (page === null || page >= totalPages.value) page = count;
  // A Table of Contents goes on the page last clicked (a contents or normal
  // page); from the cover, on the first contents page, else the first normal page
  if (element.type === "contentsList" && pageKind(props, page) === "cover") {
    page = contents ? 1 : count;
  }
  // Section Headings and Sub-headings belong on normal pages (the contents only
  // count them there): from a cover or contents page, on the first normal page
  const isHeading =
    hasProperty(element, SECTION_HEADING_PROPERTY) || hasProperty(element, SUB_HEADING_PROPERTY);
  if (isHeading && pageKind(props, page) !== "normal") page = count;
  element.pageIndex = page;
  const problem = pageProblem(element, page);
  if (problem) {
    warnSpecialPageProblem(problem);
    return false;
  }
  return true;
};

// Tracks the element being dragged from the component library (works around dataTransfer sometimes failing in the Mac Tauri environment)
const draggedLibraryElement = ref<any>(null);

// Handle drag-and-drop
const handleDragStart = (event: DragEvent, element: any) => {
  draggedLibraryElement.value = element;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/json", JSON.stringify(element));
  }
};

// Printable page area (inside the margins) and translator, used to size frame templates
// A data table's (and a project list's) width: the printable width less 50px
// on each side, centred
const dataTableWidth = () => Math.max(100, Math.round(getFrameTemplateContext().availableWidth) - 100);

const getFrameTemplateContext = (): FrameTemplateContext => ({
  availableWidth: Math.round(
    paperWidth.value -
      (reportProperties.value?.leftMargin || 0) -
      (reportProperties.value?.rightMargin || 0),
  ),
  availableHeight: Math.round(
    paperHeight.value -
      (reportProperties.value?.topMargin || 0) -
      (reportProperties.value?.bottomMargin || 0),
  ),
  t,
});

// Element Presets are made a little narrower than the page and placed inside
// it, so their selection handles stay on the page (the Page Border is the
// whole printable area)
const isLibraryPreset = (type: string) =>
  (isFrameTemplateType(type) && type !== PAGE_BORDER_TYPE) || isReportPartType(type);
const getPresetContext = (): FrameTemplateContext => {
  const ctx = getFrameTemplateContext();
  return { ...ctx, availableWidth: Math.max(100, ctx.availableWidth - 2 * PRESET_SIDE_INSET) };
};
// A preset's x kept at least the inset from both edges, when it is narrow enough
const keepPresetInset = (x: number, width: number): number => {
  const available = getFrameTemplateContext().availableWidth;
  if (width > available - 2 * PRESET_SIDE_INSET) return Math.max(0, Math.min(x, available - width));
  return Math.min(Math.max(PRESET_SIDE_INSET, x), available - PRESET_SIDE_INSET - width);
};

// Base element for a library item: frame templates are built with their content,
// everything else comes from the registry defaults
const createLibraryElement = (type: string): DesignElement =>
  isFrameTemplateType(type)
    ? buildFrameTemplate(type, isLibraryPreset(type) ? getPresetContext() : getFrameTemplateContext())
    : isReportPartType(type)
    ? buildReportPart(type, getPresetContext())
    : type === PAGE_NUMBER_TYPE
    ? buildPaginationElement(undefined, {
        fontFamily: reportProperties.value?.defaultFont?.name,
        fontSize: reportProperties.value?.defaultFont?.size,
      })
    : type === DATE_ELEMENT_TYPE
    ? buildDateElement({
        fontFamily: reportProperties.value?.defaultFont?.name,
        fontSize: reportProperties.value?.defaultFont?.size,
      })
    : type === LOCATION_ELEMENT_TYPE
    ? buildLocation()
    : type === "chart"
    ? buildChartElement()
    : type === "customTable"
    ? buildNewCustomTable()
    : ({
        ...createElement(type),
        ...getDefaultElementProperties(type),
      } as DesignElement);

// A new Location (map and address), empty or with a project's place
// A new Location; from Report Data, its place is the project's and follows it
const buildLocation = (place?: Partial<Place>, fromProject = false): DesignElement => {
  const box = buildLocationElement(place, {
    font: { fontFamily: reportProperties.value?.defaultFont?.name, fontSize: reportProperties.value?.defaultFont?.size },
    maxWidth: getFrameTemplateContext().availableWidth,
  });
  if (fromProject) setLocationSetup(box, { ...getLocationSetup(box), fromProject: true });
  return box;
};

// A new custom table: a dark header row and two empty rows, across most of the page
const buildNewCustomTable = (): DesignElement => {
  const width = Math.min(480, Math.round(getFrameTemplateContext().availableWidth));
  const headers = [1, 2, 3].map((n) => t("customTable.placeholderHeader", { n }));
  const element = {
    ...createElement("customTable"),
    table: buildCustomTable(width, headers),
  } as CustomTableElement;
  syncTableSize(element);
  return element;
};

// Tell the user a page border already exists and select it for editing
const rejectSecondPageBorder = (): boolean => {
  const existing = findPageBorder(bands.value);
  if (!existing) return false;
  notification.warning(t("framePresets.pageBorderExists"));
  selectElement(existing.bandIndex, existing.elementIndex);
  return true;
};

// Add a border around the printable area of every page. It lives in the Background
// band, which JasperReports prints behind all other content on each page.
// `droppedOnPage`: the Detail page it was dropped on (a click adds it too)
const addPageBorder = (droppedOnPage?: number) => {
  // Dropped on a whole-sheet cover: meant for the cover, which can't have one
  if (
    droppedOnPage !== undefined &&
    specialPages(reportProperties.value).fullPageCover &&
    pageKind(reportProperties.value, droppedOnPage) === "cover"
  ) {
    notification.warning(t("specialPages.borderRefusedOnCover"));
    return;
  }
  if (rejectSecondPageBorder()) return;
  saveStateToHistory();

  const ctx = getFrameTemplateContext();
  let bandIndex = bands.value.findIndex(
    (b) => b.type === BAND_TYPE_CONSTANTS.BACKGROUND,
  );
  if (bandIndex === -1) {
    bands.value.push({
      type: BAND_TYPE_CONSTANTS.BACKGROUND as BandType,
      height: ctx.availableHeight,
      elements: [],
    });
    bandIndex = bands.value.length - 1;
  }

  const backgroundBand = bands.value[bandIndex]!;
  backgroundBand.height = ctx.availableHeight;
  if (!backgroundBand.elements) backgroundBand.elements = [];

  const border = {
    ...buildFrameTemplate(PAGE_BORDER_TYPE, ctx),
    uuid: crypto.randomUUID(),
    x: 0,
    y: 0,
  } as DesignElement;
  backgroundBand.elements.push(border);
  // A whole-sheet cover never shows the page border: say so
  if (specialPages(reportProperties.value).fullPageCover) {
    notification.warning(t("specialPages.borderNotOnCover"));
  }

  const elementIndex = backgroundBand.elements.length - 1;
  selectElement(bandIndex, elementIndex);
  handleElementCreated(border, bandIndex, elementIndex);
  updateJRXML();
};

// Tell the user the template already has a watermark and select it
const rejectSecondWatermark = (): boolean => {
  const existing = findWatermark(bands.value);
  if (!existing) return false;
  notification.info(t("watermark.exists"));
  selectElement(existing.bandIndex, existing.elementIndex);
  return true;
};

// The Page Border / Watermark tile's menu once there is one (Element Library):
// Edit selects it (its panel opens), Remove takes it off, one undo step
const findSingleton = (type: string) =>
  type === WATERMARK_TYPE ? findWatermark(bands.value) : findPageBorder(bands.value);
// The section holding the template's Table of Contents (one per template)
const contentsHolder = () =>
  bands.value.find((b) => b.type !== BAND_TYPE_CONSTANTS.BACKGROUND && findTableOfContents(b.elements ?? []));
const selectExistingSingleton = (type: string): void => {
  if (type === CONTENTS_TILE_TYPE) {
    const toc = findTableOfContents(contentsHolder()?.elements ?? []);
    if (toc?.uuid) selectionStore.revealUuid = toc.uuid;
    return;
  }
  const existing = findSingleton(type);
  if (existing) selectElement(existing.bandIndex, existing.elementIndex);
};
const removeExistingSingleton = (type: string): void => {
  if (type === CONTENTS_TILE_TYPE) {
    const band = contentsHolder();
    if (!band) return;
    saveStateToHistory();
    takeTableOfContents(band.elements);
    selectedElement.value = null;
    selectedElements.value = [];
    updateJRXML();
    notification.success(t("elementLibrary.added.contents.removed"));
    return;
  }
  const existing = findSingleton(type);
  if (!existing) return;
  saveStateToHistory();
  bands.value[existing.bandIndex]?.elements.splice(existing.elementIndex, 1);
  selectedElement.value = null;
  selectedElements.value = [];
  updateJRXML();
  notification.success(t(`elementLibrary.added.${type === WATERMARK_TYPE ? "watermark" : "pageBorder"}.removed`));
};

// The Background band (made when missing), as tall as the printable area
const ensureBackgroundBand = (): number => {
  const ctx = getFrameTemplateContext();
  let bandIndex = bands.value.findIndex((b) => b.type === BAND_TYPE_CONSTANTS.BACKGROUND);
  if (bandIndex === -1) {
    bands.value.push({ type: BAND_TYPE_CONSTANTS.BACKGROUND as BandType, height: ctx.availableHeight, elements: [] });
    bandIndex = bands.value.length - 1;
  }
  const band = bands.value[bandIndex]!;
  band.height = Math.max(band.height, ctx.availableHeight);
  if (!band.elements) band.elements = [];
  return bandIndex;
};

// Add a watermark behind the content of every page (the Background band).
// One per template: a second click or drop selects the one there is.
// It prints on every page (the cover too), wherever it was dropped
const addWatermark = () => {
  if (rejectSecondWatermark()) return;
  saveStateToHistory();
  const bandIndex = ensureBackgroundBand();
  const ctx = getFrameTemplateContext();
  const watermark = buildWatermarkElement(
    { width: ctx.availableWidth, height: ctx.availableHeight },
    { text: te("watermark.words.DRAFT") ? t("watermark.words.DRAFT") : "DRAFT" },
  );
  // First in the band: it prints behind the page border
  const band = bands.value[bandIndex]!;
  band.elements.unshift(watermark);
  selectElement(bandIndex, 0);
  handleElementCreated(watermark, bandIndex, 0);
  updateJRXML();
};

// Page Number tile, position picked: the page header (top) or footer (bottom),
// aligned the way the position says. Dragging the tile drops it in any band.
const addPageNumber = (position: PaginationPosition) => {
  const bandIndex = findPaginationTargetBand(bands.value, position);
  const band = bands.value[bandIndex];
  if (!band) {
    notification.warning(t("pagination.noBand"));
    return;
  }

  const element = buildPaginationElement(position, {
    fontFamily: reportProperties.value?.defaultFont?.name,
    fontSize: reportProperties.value?.defaultFont?.size,
  });
  Object.assign(
    element,
    placePaginationInBand(
      element,
      position,
      getFrameTemplateContext().availableWidth,
      band.height,
    ),
  );

  // Fits the band, growing it when it is too short; too tall is refused
  if (!placeOnPage(bandIndex, element)) return;
  const plan = planDropInBand(bandIndex, element);
  if (plan.kind === "tooTall") {
    warnTooTallForBand(bandIndex, element.height, plan.maxHeight);
    return;
  }

  saveStateToHistory();
  applyDropInBand(bandIndex, element, plan);
  if (!band.elements) band.elements = [];
  band.elements.push(element);

  const elementIndex = band.elements.length - 1;
  selectElement(bandIndex, elementIndex);
  handleElementCreated(element, bandIndex, elementIndex);
  updateJRXML();
};

// Report part tile clicked: the header banner goes to the Page Header, the footer
// to the Page Footer, everything else to the last clicked band. Full-width parts
// start at the left margin. Dragging the tile drops it in any band.
const addReportPart = (type: ReportPartType) => {
  const wantedBand = reportPartBand(type);
  const bandIndex = wantedBand
    ? bands.value.findIndex((b) => b.type === wantedBand)
    : insertBandIndex();
  const band = bands.value[bandIndex];
  if (!band) {
    if (wantedBand) {
      notification.warning(t("reportParts.noBand", { band: getBandDisplayName(wantedBand) }));
    }
    return;
  }

  const element: DesignElement = {
    ...buildReportPart(type, getPresetContext()),
    uuid: crypto.randomUUID(),
  };
  element.x = isFullWidthPart(type) ? PRESET_SIDE_INSET : 50;
  element.y = wantedBand ? 0 : 20;
  // A Table of Contents is centred across the page
  if (element.type === "contentsList") element.x = Math.round((getFrameTemplateContext().availableWidth - element.width) / 2);

  // Fits the band, growing it when it is too short; too tall is refused
  if (!placeOnPage(bandIndex, element)) return;
  const plan = planDropInBand(bandIndex, element);
  if (plan.kind === "tooTall") {
    warnTooTallForBand(bandIndex, element.height, plan.maxHeight);
    return;
  }

  saveStateToHistory();
  applyDropInBand(bandIndex, element, plan);
  if (!band.elements) band.elements = [];
  band.elements.push(element);

  const elementIndex = band.elements.length - 1;
  selectElement(bandIndex, elementIndex);
  handleElementCreated(element, bandIndex, elementIndex);
  updateJRXML();
};

// Chart tile, type picked: goes in the last clicked band, centred across the
// page. Dragging the tile drops a bar chart wherever it is released.
const addChart = (chartType: ChartType) => {
  const bandIndex = insertBandIndex();
  const band = bands.value[bandIndex];
  if (!band) return;

  const element: DesignElement = { ...buildChartElement(chartType), uuid: crypto.randomUUID() };
  const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
  element.width = Math.min(element.width, availableWidth);
  element.x = Math.round((availableWidth - element.width) / 2);
  element.y = 20;

  // Fits the band, growing it when it is too short; too tall is refused
  if (!placeOnPage(bandIndex, element)) return;
  const plan = planDropInBand(bandIndex, element);
  if (plan.kind === "tooTall") {
    warnTooTallForBand(bandIndex, element.height, plan.maxHeight);
    return;
  }

  saveStateToHistory();
  applyDropInBand(bandIndex, element, plan);
  if (!band.elements) band.elements = [];
  band.elements.push(element);

  const elementIndex = band.elements.length - 1;
  selectElement(bandIndex, elementIndex);
  handleElementCreated(element, bandIndex, elementIndex);
  updateJRXML();
};

// A Report Data table's chart icon clicked: a bar chart added like the Chart
// tile's, its setup popup opened on that table
const addChartFromSource = (source: ReportSourceRef) => {
  const before = selectedElement.value;
  addChart("bar");
  const placed = selectedElement.value;
  if (!placed || placed === before) return;
  const location = { bandIndex: placed.bandIndex, elementIndex: placed.elementIndex, parentFrameIndex: placed.parentFrameIndex };
  if (chartAt(location)) openChartConfig(location, { sourceId: source.sourceId });
};

// Table tile, kind picked. "Type my own": a typed table in the last clicked band,
// centred, open for typing. "Use project data": the setup popup, which makes the
// table in Detail on Apply (nothing is added when it is closed). Dragging the
// tile drops an empty project-data table.
// Image tile: the project's photos or a file from the computer first; the
// picture spot is added only once a picture is chosen (like a project-data table)
const tilePicture = ref<{ open: boolean; tab: "photos" | "computer" }>({ open: false, tab: "photos" });
const openImageTileChooser = (from: "photos" | "computer") => {
  tilePicture.value = { open: true, tab: from };
};
// Added like a click on the tile, with the picture in it: one undo step
const addImageWithPicture = (picture: ChosenPicture) => {
  const image = handleElementDoubleClick({ type: "image" });
  if (image?.type !== "image") return;
  setImagePicture(image, toImageExpression(picture.source), picture.name);
  updateJRXML();
};

const addTable = (kind: "typed" | "data") => {
  if (kind === "data") {
    const detailIndex = bands.value.findIndex((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
    if (detailIndex === -1) return;
    openTableConfig(null, {
      newAt: { bandIndex: detailIndex, y: 20, pageIndex: specialPages(reportProperties.value).count },
    });
    return;
  }
  const bandIndex = insertBandIndex();
  const band = bands.value[bandIndex];
  if (!band) return;

  const element: DesignElement = { ...buildNewCustomTable(), uuid: crypto.randomUUID() };
  const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
  element.x = Math.max(0, Math.round((availableWidth - element.width) / 2));
  element.y = 20;

  // Fits the band, growing it when it is too short; too tall is refused
  if (!placeOnPage(bandIndex, element)) return;
  const plan = planDropInBand(bandIndex, element);
  if (plan.kind === "tooTall") {
    warnTooTallForBand(bandIndex, element.height, plan.maxHeight);
    return;
  }

  saveStateToHistory();
  applyDropInBand(bandIndex, element, plan);
  if (!band.elements) band.elements = [];
  band.elements.push(element);

  const elementIndex = band.elements.length - 1;
  selectElement(bandIndex, elementIndex);
  handleElementCreated(element, bandIndex, elementIndex);
  editingElement.value = { bandIndex, elementIndex };
  updateJRXML();
};

// Barcode tile, type picked: goes in the last clicked band, centred across
// the page, with the type's sample value. Dragging the tile drops a Code 128.
const addBarcode = (barcodeType: BarcodeType) => {
  const bandIndex = insertBandIndex();
  const band = bands.value[bandIndex];
  if (!band) return;

  const element = { ...buildBarcodeElement(barcodeType), uuid: crypto.randomUUID() } as DesignElement;
  const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
  element.width = Math.min(element.width, availableWidth);
  element.x = Math.round((availableWidth - element.width) / 2);
  element.y = 20;

  // Fits the band, growing it when it is too short; too tall is refused
  if (!placeOnPage(bandIndex, element)) return;
  const plan = planDropInBand(bandIndex, element);
  if (plan.kind === "tooTall") {
    warnTooTallForBand(bandIndex, element.height, plan.maxHeight);
    return;
  }

  saveStateToHistory();
  applyDropInBand(bandIndex, element, plan);
  if (!band.elements) band.elements = [];
  band.elements.push(element);

  const elementIndex = band.elements.length - 1;
  selectElement(bandIndex, elementIndex);
  handleElementCreated(element, bandIndex, elementIndex);
  updateJRXML();
};

// A page's size and margins, as they are now (kept before a change)
const pageGeometryOf = (p: PageGeometry): PageGeometry => ({
  pageWidth: p.pageWidth,
  pageHeight: p.pageHeight,
  leftMargin: p.leftMargin,
  rightMargin: p.rightMargin,
  topMargin: p.topMargin,
  bottomMargin: p.bottomMargin,
});

// The printable area of a page size and margins
const printableAreaOf = (p: PageGeometry) => ({
  width: p.pageWidth - (p.leftMargin || 0) - (p.rightMargin || 0),
  height: p.pageHeight - (p.topMargin || 0) - (p.bottomMargin || 0),
});

// After the paper size, orientation or margins change (already one undo
// step). With the page as it was (`before`), the content follows the page
// (adaptContentToPage: scaled with the printable width, gaps kept, a cover /
// contents page scaled as a whole); then the page border takes the new
// printable area and anything still not fitting is moved in. What reaches
// past a normal page's bottom carries on to a new page (sectionFit, with
// its own message)
const handlePageSetupChange = (before?: PageGeometry) => {
  ensureBandsFitPage();
  const ctx = getFrameTemplateContext();
  const now = reportProperties.value;
  let adapted = 0;
  if (before) {
    const was = { ...now, ...before };
    adapted = adaptContentToPage(
      bands.value,
      (band, pageIndex) => {
        const from = band.type === BAND_TYPE_CONSTANTS.DETAIL ? specialPageArea(was, pageIndex) : null;
        const to = band.type === BAND_TYPE_CONSTANTS.DETAIL ? specialPageArea(now, pageIndex) : null;
        if (from && to) return { from, to, special: true };
        return { from: printableAreaOf(was), to: printableAreaOf(now), special: false };
      },
      textHeightAt,
    );
  }
  const { borderResized, moved } = fitContentToPage(
    bands.value,
    { width: ctx.availableWidth, height: ctx.availableHeight },
    (pageIndex) => specialPageArea(reportProperties.value, pageIndex),
  );
  const messages = [
    borderResized ? t("canvas.pageBorderResized") : "",
    adapted > 0 ? t("canvas.contentFollowedPage") : moved > 0 ? t("canvas.elementsMovedToFit", moved) : "",
  ].filter(Boolean);
  if (messages.length) notification.info(messages.join(" "));
  updateJRXML();
};

// A library tile clicked: add its item (where it goes depends on the kind)
// Returns the element added (none: refused or not added here)
const handleElementDoubleClick = (element: any): DesignElement | undefined => {
  if (element.type === PAGE_BORDER_TYPE) {
    addPageBorder();
    return;
  }
  if (element.type === WATERMARK_TYPE) {
    addWatermark();
    return;
  }
  // A cover / contents design sets that page's design
  if (isCoverDesignType(element.type) || isContentsDesignType(element.type)) {
    applyDesignFromLibrary(element.type);
    return;
  }
  // The library asks for a position or a chart type first
  if (element.type === PAGE_NUMBER_TYPE || element.type === "chart") return;
  if (isReportPartType(element.type)) {
    addReportPart(element.type);
    return;
  }

  // No band clicked yet (or it no longer exists): Detail
  lastClickedBandIndex.value = insertBandIndex();

  // Tables always go in the Detail section (the one that grows onto new pages)
  if (element.type === "table") {
    const detailIndex = bands.value.findIndex((b) => b.type === BAND_TYPE_CONSTANTS.DETAIL);
    if (detailIndex !== -1) lastClickedBandIndex.value = detailIndex;
  }

  // Get the target band
  const targetBand = bands.value[lastClickedBandIndex.value];
  if (!targetBand) {
    console.error("Target band does not exist");
    return;
  }

  // Save state to history
  saveStateToHistory();

  // Create the new element
  let newElement: DesignElement = {
    ...createLibraryElement(element.type),
    uuid: crypto.randomUUID(), // Generate a UUID
    x: 50, // Default position
    y: 20, // Default position
  } as DesignElement;
  // A preset keeps its space from the page's left and right edges
  if (isLibraryPreset(element.type)) newElement.x = keepPresetInset(newElement.x, newElement.width);

  // A table is horizontally centered with equal space on left and right sides
  if (element.type === "table") {
    const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
    const sideMargin = 50;
    newElement.width = Math.max(100, availableWidth - sideMargin * 2);
    newElement.x = Math.round((availableWidth - newElement.width) / 2);
    newElement.y = 20;
  }

  // For rectangles, ellipses, frames, and images, use a compact default size
  // instead of stretching the element across the whole band
  if (["rectangle", "ellipse", "frame", "image"].includes(element.type)) {
    const defaultSize = getDefaultElementSize(element.type, targetBand.height);
    newElement.width = defaultSize.width;
    newElement.height = defaultSize.height;
  }

  if (!placeOnPage(lastClickedBandIndex.value, newElement)) return;

  // Ensure the band has an elements array
  if (!targetBand.elements) {
    targetBand.elements = [];
  }

  // Add the element to the target band
  targetBand.elements.push(newElement);

  // Select the newly added element
  const newElementIndex = targetBand.elements.length - 1;
  selectElement(lastClickedBandIndex.value, newElementIndex);

  // Fire the element-created event
  handleElementCreated(newElement, lastClickedBandIndex.value, newElementIndex);

  // Update JRXML
  updateJRXML();
  return newElement;
};

// `place`: an element to put where the drop happened (a chart chosen for a
// dropped project table), instead of what is being dragged
const handleDrop = (event: DragEvent, pageIndex?: number, place?: { type: string }) => {
  event.preventDefault();
  if (readOnlyTemplate.value) return;

  // A source, column or project detail from the "Report Data" list
  const dataDrag = place ? null : readDataSourceDrag(event);
  let elementData: any = place ?? null;
  if (dataDrag?.kind === "projectField") {
    endDataSourceDrag();
    highlightedBandIndex.value = null;
    dropTargetBlocked.value = false;
    // Onto an existing text or image element: its content becomes the value
    if (fillDroppedProjectValue(event, dataDrag)) return;
    // Elsewhere: a new Text element (or an Image for the logo, a Location for
    // the location) placed like a library element, holding the value
    elementData = dataDrag.field.type === "location" ? { type: LOCATION_ELEMENT_TYPE, place: readPlace(dataDrag.value), fromProject: true } : {
      type: dataDrag.field.type === "image" ? "image" : "textField",
      projectValue: {
        field: dataDrag.field,
        value: dataDrag.value,
      },
    };
  } else if (dataDrag?.kind === "projectTable") {
    endDataSourceDrag();
    highlightedBandIndex.value = null;
    dropTargetBlocked.value = false;
    // A list (manager, team, companies, contracts): a table of the project's
    // rows (Detail only, like a data table): the sample project's on the
    // canvas, the run's project's in the PDF
    elementData = { type: "table", projectTable: dataDrag.table };
  } else if (dataDrag) {
    endDataSourceDrag();
    highlightedBandIndex.value = null;
    dropTargetBlocked.value = false;
    handleDataSourceDrop(event, dataDrag, pageIndex);
    return;
  }

  // Prefer reading from internal state (works around dataTransfer sometimes being unavailable in the Mac Tauri environment)
  if (elementData) {
    // Already known (a project detail)
  } else if (draggedLibraryElement.value) {
    elementData = draggedLibraryElement.value;
    draggedLibraryElement.value = null; // Reset the state
  } else if (event.dataTransfer) {
    try {
      const data = event.dataTransfer.getData("application/json");
      if (data) {
        elementData = JSON.parse(data);
      }
    } catch (e) {
      console.error("Failed to parse drag data:", e);
    }
  }

  if (elementData) {
    // Get the target page sheet
    const targetSheet =
      ((event.target as HTMLElement)?.closest(".page-sheet") as HTMLElement) ||
      (document.querySelector(".page-sheet") as HTMLElement) ||
      (document.querySelector(".paper") as HTMLElement);
    if (!targetSheet) return;

    let targetPageIndex = pageIndex ?? 0;
    if (targetSheet.dataset.pageIndex !== undefined) {
      targetPageIndex = parseInt(targetSheet.dataset.pageIndex, 10);
    }

    const currentZoom = zoomLevel.value;
    const targetBandEl = (event.target as HTMLElement)?.closest(
      ".band",
    ) as HTMLElement;

    let bandIndex = 0;
    let scaledX = 0;
    let scaledY = 0;

    if (targetBandEl && targetBandEl.dataset.bandIndex !== undefined) {
      bandIndex = parseInt(targetBandEl.dataset.bandIndex, 10);
      const bandRect = targetBandEl.getBoundingClientRect();
      scaledX = (event.clientX - bandRect.left) / currentZoom;
      scaledY = (event.clientY - bandRect.top) / currentZoom;
    } else {
      // Fallback: Find detail band
      const dIndex = bands.value.findIndex(
        (b) => b.type === BAND_TYPE_CONSTANTS.DETAIL,
      );
      bandIndex = dIndex !== -1 ? dIndex : 0;
      const sheetRect = targetSheet.getBoundingClientRect();
      scaledX = (event.clientX - sheetRect.left) / currentZoom;
      scaledY = (event.clientY - sheetRect.top) / currentZoom;
    }

    // A cover / contents design sets the design of the page it is dropped on
    // (or of the cover / first contents page; added when missing)
    if (isCoverDesignType(elementData.type) || isContentsDesignType(elementData.type)) {
      applyDesignFromLibrary(elementData.type, targetPageIndex);
      highlightedBandIndex.value = null;
      return;
    }

    // A page border always goes to the Background band, wherever it is dropped
    if (elementData.type === PAGE_BORDER_TYPE) {
      addPageBorder(targetPageIndex);
      highlightedBandIndex.value = null;
      return;
    }
    // So does a watermark (it prints behind every page)
    if (elementData.type === WATERMARK_TYPE) {
      addWatermark();
      highlightedBandIndex.value = null;
      return;
    }

    // Create the new element
    // Center it on the cursor using its own compact default size
    const baseElement = elementData.place
      ? buildLocation(elementData.place, elementData.fromProject)
      : elementData.projectTable
      ? buildProjectListTable(elementData.projectTable, dataTableWidth(), {
          datasets: usedDatasetNames(bands.value),
          names: usedTableNames(bands.value),
        })
      : createLibraryElement(elementData.type);
    const droppedSize =
      isFrameTemplateType(elementData.type) ||
      isReportPartType(elementData.type) ||
      [PAGE_NUMBER_TYPE, DATE_ELEMENT_TYPE, LOCATION_ELEMENT_TYPE, "table", "chart", "customTable"].includes(elementData.type)
      ? { width: baseElement.width, height: baseElement.height }
      : getDefaultElementSize(elementData.type);
    let newElement: DesignElement = {
      ...baseElement,
      uuid: crypto.randomUUID(), // Generate a UUID
      x: Math.round(Math.max(0, scaledX - droppedSize.width / 2)), // Center horizontally on the cursor
      y: Math.round(Math.max(0, scaledY - droppedSize.height / 2)), // Center vertically on the cursor
    } as DesignElement;

    // For detail band elements, assign pageIndex
    if (bands.value[bandIndex]?.type === BAND_TYPE_CONSTANTS.DETAIL) {
      newElement.pageIndex = targetPageIndex;
      // A page number or project-data table can't go on a cover or contents page
      const problem = pageProblem(newElement, targetPageIndex);
      if (problem) {
        warnSpecialPageProblem(problem);
        highlightedBandIndex.value = null;
        return;
      }
    } else {
      const problem = secondContentsProblem(newElement);
      if (problem) {
        warnSpecialPageProblem(problem);
        highlightedBandIndex.value = null;
        return;
      }
    }

    // Tables live in the Detail section, the only one that grows onto new
    // pages, and are centered with equal space on left and right sides
    if (elementData.type === "table") {
      if (bands.value[bandIndex]?.type !== BAND_TYPE_CONSTANTS.DETAIL) {
        notification.warning(t("dataTable.onlyInDetail"));
        highlightedBandIndex.value = null;
        return;
      }
      const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
      newElement.width = dataTableWidth();
      newElement.x = Math.round((availableWidth - newElement.width) / 2);
    }

    const targetBand = bands.value[bandIndex];
    if (targetBand && targetBand.elements) {
      // For rectangles, ellipses, frames, and images, apply a compact default
      // size instead of stretching the element across the whole band
      if (
        ["rectangle", "ellipse", "frame", "image"].includes(elementData.type)
      ) {
        const defaultSize = getDefaultElementSize(
          elementData.type,
          targetBand.height,
        );
        newElement.width = defaultSize.width;
        newElement.height = defaultSize.height;
      }

      // A project detail, centred on the cursor. It shows its field's name
      // («Project Name»); the real value is longer or shorter, so a short
      // detail keeps the usual width (more when the name needs it) and a long
      // text its width with one line's height (it grows in the PDF)
      if (elementData.projectValue) {
        const { field, value } = elementData.projectValue as { field: ProjectField; value: string | null };
        applyProjectValue(newElement, field, value ?? "");
        const size = projectFieldSize(field);
        newElement.width = Math.min(size.width, Math.round(printableWidth.value));
        newElement.height = size.height;
        if (newElement.type === "textField") {
          const font = reportProperties.value?.defaultFont;
          const measured = { ...(newElement as any), shownText: formatCanvasText(newElement as TextFieldElement) };
          if (field.type !== "longText") {
            // 1px spare so rounding in the browser never wraps the last word
            const natural = measureTextElementWidth(measured, font) + 1;
            newElement.width = Math.round(Math.min(Math.max(natural, size.width), printableWidth.value));
          }
          newElement.height = calculateTextElementHeight({ ...measured, width: newElement.width }, font);
        }
        newElement.x = Math.round(Math.max(0, scaledX - newElement.width / 2));
        newElement.y = Math.round(Math.max(0, scaledY - newElement.height / 2));
      }

      // Land on the grid, or in line with a nearby element, like a dragged one
      const dropSnap = buildSnapContext(bandIndex, targetPageIndex, undefined, newElement);
      const snappedDrop = snapMove(newElement, dropSnap.targets, getSnapOptions(event, dropSnap));
      newElement.x = Math.max(0, snappedDrop.x);
      newElement.y = Math.max(0, snappedDrop.y);

      // Keep table horizontally centered with equal space on left and right
      if (newElement.type === "table") {
        const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
        newElement.x = Math.round((availableWidth - newElement.width) / 2);
      }
      // A preset keeps its space from the page's left and right edges
      if (isLibraryPreset(elementData.type)) newElement.x = keepPresetInset(newElement.x, newElement.width);

      // Detect whether it is being dropped on a Frame
      let targetFrameIndex = -1;

      // Iterate over the Frames in the Band to check whether the new element lands on one.
      // Frames themselves are never nested: selection only supports one frame level.
      const canNest = canGoInBox(newElement, newElement.pageIndex);
      for (let i = targetBand.elements.length - 1; canNest && i >= 0; i--) {
        const el = targetBand.elements[i];
        if (!el) continue;
        // Only the boxes on the page it is dropped on
        if (targetBand.type === BAND_TYPE_CONSTANTS.DETAIL && (el.pageIndex ?? 0) !== (newElement.pageIndex ?? 0)) continue;
        // (not a Location: it holds only its map and address)
        if (el.type === "frame" && !isLocationElement(el)) {
          // Check whether the new element's center point is inside the Frame
          const centerX = newElement.x + newElement.width / 2;
          const centerY = newElement.y + newElement.height / 2;

          if (
            centerX >= el.x &&
            centerX <= el.x + el.width &&
            centerY >= el.y &&
            centerY <= el.y + el.height
          ) {
            targetFrameIndex = i;
            break;
          }
        }
      }

      // Dropped in the band itself: it must fit, growing the band up to its
      // maximum if needed; too tall is refused before anything changes
      const bandPlan =
        targetFrameIndex === -1 ? planDropInBand(bandIndex, newElement) : null;
      if (bandPlan?.kind === "tooTall") {
        warnTooTallForBand(bandIndex, newElement.height, bandPlan.maxHeight);
        highlightedBandIndex.value = null;
        dropTargetBlocked.value = false;
        return;
      }

      // Save state to history
      saveStateToHistory();

      if (targetFrameIndex !== -1) {
        // Add it to the Frame
        const frame = targetBand.elements[targetFrameIndex] as FrameElement;
        if (!frame.elements) frame.elements = [];

        // Convert to coordinates relative to the Frame
        newElement.x -= frame.x;
        newElement.y -= frame.y;

        // Bounds check within the Frame
        if (newElement.x < 0) newElement.x = 0;
        if (newElement.y < 0) newElement.y = 0;
        if (newElement.x + newElement.width > frame.width)
          newElement.x = Math.max(0, frame.width - newElement.width);
        if (newElement.y + newElement.height > frame.height)
          newElement.y = Math.max(0, frame.height - newElement.height);

        frame.elements.push(newElement);
        // Select the newly added element; note that parentFrameIndex must be passed
        const frameElementIndex = frame.elements.length - 1;
        selectElement(bandIndex, frameElementIndex, false, targetFrameIndex);

        // Fire the element-created event; parentFrameIndex must be passed when adding to a Frame
        handleElementCreated(
          newElement,
          bandIndex,
          frameElementIndex,
          targetFrameIndex,
        );
      } else {
        // Add it to the Band (original logic)
        // Ensure the element does not exceed the margin limits
        const availableWidth =
          paperWidth.value -
          (reportProperties.value?.leftMargin || 0) -
          (reportProperties.value?.rightMargin || 0);

        // Constrain the element so it doesn't exceed the right boundary
        if (newElement.x + newElement.width > availableWidth) {
          newElement.x = Math.round(availableWidth - newElement.width);
        }

        // Ensure the element's width doesn't exceed the available space
        if (newElement.width > availableWidth) {
          newElement.width = Math.round(availableWidth);
        }

        // Inside the band: moved up, or the band grows (checked above)
        if (bandPlan) applyDropInBand(bandIndex, newElement, bandPlan);

        targetBand.elements.push(newElement);

        // Select the newly added element
        const newElementIndex = targetBand.elements.indexOf(newElement);
        selectElement(bandIndex, newElementIndex);

        // Fire the element-created event
        handleElementCreated(newElement, bandIndex, newElementIndex);
      }

      // Update JRXML
      updateJRXML();
    }
  }

  // Clear the highlight state
  highlightedBandIndex.value = null;
  dropTargetBlocked.value = false;
};

// Handle visual feedback while dragging
const handleDragOver = (event: DragEvent) => {
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "copy";
  }

  // A page border goes to the Background band wherever it is dropped: the whole
  // printable area lights up instead of the band under the pointer
  if (isBackgroundTile(draggedLibraryElement.value?.type) && !isDataSourceDrag(event)) {
    highlightedBandIndex.value = -1;
    dropTargetBlocked.value = false;
    return;
  }

  // The band under the pointer (same lookup as moving an element)
  const { bandUnderMouse } = getTargetBandAndSheetUnderPoint(event.clientX, event.clientY);
  const bandIndex =
    bandUnderMouse?.dataset.bandIndex !== undefined
      ? parseInt(bandUnderMouse.dataset.bandIndex, 10)
      : -1;
  highlightedBandIndex.value = bandIndex;

  // Red when the new element is too tall for that band (the drop is refused)
  const type: string | undefined = draggedLibraryElement.value?.type;
  const band = bands.value[bandIndex];
  // A table (or data dropped beside one) can only go in the Detail section
  const needsDetail =
    type === "table" ||
    (isDataSourceDrag(event) &&
      !(event.target as HTMLElement)?.closest?.("[data-table-uuid], [data-chart-uuid]"));
  dropTargetBlocked.value =
    (needsDetail && !!band && band.type !== BAND_TYPE_CONSTANTS.DETAIL) ||
    (!!type &&
      !!band &&
      !isBackgroundTile(type) &&
      getLibraryDropHeight(type, band.height) > getBandMaxHeight(bandIndex));
};

// Height a library item gets when dropped in a band of the given height
// (same sizes as handleDrop); built items are cached for the drag
const libraryHeightCache = new Map<string, number>();
const getLibraryDropHeight = (type: string, bandHeight: number): number => {
  if (["rectangle", "ellipse", "frame", "image"].includes(type)) {
    return getDefaultElementSize(type, bandHeight).height;
  }
  let height = libraryHeightCache.get(type);
  if (height === undefined) {
    height = createLibraryElement(type).height;
    libraryHeightCache.set(type, height);
  }
  return height;
};

// ==================== Data tables ====================

// Where a table sits in the model
interface TableLocation {
  bandIndex: number;
  elementIndex: number;
  parentFrameIndex?: number;
}

// Any element (boxes' contents included) by its uuid
const findElementByUuid = (uuid: string): TableLocation | null => {
  for (let b = 0; b < bands.value.length; b++) {
    const elements = bands.value[b]?.elements ?? [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el?.uuid === uuid) return { bandIndex: b, elementIndex: i };
      if (el?.type === "frame") {
        const j = ((el as FrameElement).elements ?? []).findIndex((child) => child.uuid === uuid);
        if (j !== -1) return { bandIndex: b, elementIndex: j, parentFrameIndex: i };
      }
    }
  }
  return null;
};

const elementAtLocation = (location: TableLocation): DesignElement | undefined => {
  const band = bands.value[location.bandIndex];
  return location.parentFrameIndex !== undefined
    ? (band?.elements[location.parentFrameIndex] as FrameElement | undefined)?.elements?.[location.elementIndex]
    : band?.elements[location.elementIndex];
};

// The place a dragged location carries (a ProjectLocation as JSON)
const readPlace = (value: string | null): Place => {
  try {
    return toPlace(value ? JSON.parse(value) : null);
  } catch {
    return toPlace(null);
  }
};

// A project's location (or one of its fields) dropped onto a Location (its
// box or a part): its place changes, its look, layout and zoom stay. Other
// details are refused with a message. One undo step.
const fillDroppedLocation = (
  location: TableLocation,
  drag: Extract<DataSourceDragPayload, { kind: "projectField" }>,
) => {
  const boxLocation =
    location.parentFrameIndex !== undefined
      ? { bandIndex: location.bandIndex, elementIndex: location.parentFrameIndex }
      : location;
  const box = elementAtLocation(boxLocation);
  if (!box || !isLocationElement(box)) return;
  const field = drag.field;
  if (field.type !== "location" && !field.key.startsWith("location.")) {
    notification.warning(t("reportData.dropNotOnLocation"));
    return;
  }
  saveStateToHistory();
  // The whole place follows the project from now on; one field is typed in
  const patch =
    field.type === "location"
      ? { ...readPlace(drag.value), fromProject: true }
      : { [field.key.slice("location.".length) as PlaceField]: drag.value ?? "", fromProject: false };
  updateLocation(box as FrameElement, patch, { fontFamily: reportProperties.value?.defaultFont?.name, fontSize: reportProperties.value?.defaultFont?.size });
  selectElement(boxLocation.bandIndex, boxLocation.elementIndex);
  updateJRXML();
};

// A project detail dropped onto a text, image or barcode element: its content
// becomes the value, keeping its place, size and look (one undo step). Text
// details go in text elements and barcodes (when the type can hold the value),
// the logo in image elements; anything else is refused with a message. Returns false when the drop wasn't on such an element.
const fillDroppedProjectValue = (
  event: DragEvent,
  drag: Extract<DataSourceDragPayload, { kind: "projectField" }>,
): boolean => {
  const target = (event.target as HTMLElement)?.closest?.("[data-element-uuid]") as HTMLElement | null;
  let location = target?.dataset.elementUuid ? findElementByUuid(target.dataset.elementUuid) : null;
  let element = location ? elementAtLocation(location) : undefined;
  // Onto a Heading (its box, not one of its parts): its title takes the detail,
  // never a new text inside the heading
  if (location && element?.type === "frame" && hasProperty(element, SECTION_HEADING_PROPERTY)) {
    const heading = element as FrameElement;
    const title = sectionHeadingParts(heading).titleParts.find((part) => part.type === "textField");
    const index = title ? (heading.elements ?? []).indexOf(title) : -1;
    if (index !== -1 && location.parentFrameIndex === undefined) {
      location = { bandIndex: location.bandIndex, elementIndex: index, parentFrameIndex: location.elementIndex };
      element = title;
    }
  }
  if (location && element && (isLocationElement(element) || isLocationPart(element))) {
    fillDroppedLocation(location, drag);
    return true;
  }
  // The whole location dropped elsewhere: a new Location there
  if (drag.field.type === "location") return false;
  // Tables, the Table of Contents and charts don't take a detail: a new text
  // dropped on top of them would cover their rows
  if (element && ["table", "customTable", "contentsList", "chart"].includes(element.type)) {
    notification.warning(
      t(
        element.type === "contentsList"
          ? "reportData.dropNotOnContents"
          : element.type === "chart"
            ? "reportData.dropTextOnText"
            : "reportData.dropNotInTable",
      ),
    );
    return true;
  }
  if (!location || !element || !["textField", "image", "barcode"].includes(element.type)) return false;

  // A barcode holds a fixed code its type must accept: a detail has no value
  // until the report runs (a template has no project), so it is refused
  if (element.type === "barcode") {
    notification.warning(t("reportData.dropNotOnBarcode"));
    return true;
  }

  if (!canTakeProjectField(element, drag.field)) {
    notification.warning(
      t(
        drag.field.type === "image"
          ? "reportData.dropImageOnImage"
          : isPagination(element)
            ? "reportData.dropNotOnPageNumber"
            : isHeadingNumberPart(element)
            ? "reportData.dropNotOnHeadingNumber"
            : isWatermark(element)
            ? "reportData.dropTextOnText"
            : isDateElement(element)
            ? "reportData.dropNotOnDate"
            : "reportData.dropTextOnText",
      ),
    );
    return true;
  }
  saveStateToHistory();
  applyProjectValue(element, drag.field, drag.value ?? "");
  selectElement(location.bandIndex, location.elementIndex, false, location.parentFrameIndex);
  updateJRXML();
  return true;
};

const findTableByUuid = (uuid: string): TableLocation | null => {
  for (let b = 0; b < bands.value.length; b++) {
    const elements = bands.value[b]?.elements ?? [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el?.type === "table" && el.uuid === uuid) return { bandIndex: b, elementIndex: i };
      if (el?.type === "frame") {
        const j = ((el as FrameElement).elements ?? []).findIndex(
          (child) => child.type === "table" && child.uuid === uuid,
        );
        if (j !== -1) return { bandIndex: b, elementIndex: j, parentFrameIndex: i };
      }
    }
  }
  return null;
};

const tableAt = (loc: TableLocation | null): TableElement | null => {
  if (!loc) return null;
  const band = bands.value[loc.bandIndex];
  const el =
    loc.parentFrameIndex !== undefined
      ? (band?.elements?.[loc.parentFrameIndex] as FrameElement | undefined)?.elements?.[loc.elementIndex]
      : band?.elements?.[loc.elementIndex];
  return el?.type === "table" ? (el as TableElement) : null;
};

// ---- One Table, two kinds of content: "From project data" / "Typed by me" ----

// A table in a section (tables never sit inside a box)
const topLevelElementAt = (loc: TableLocation) =>
  loc.parentFrameIndex === undefined ? bands.value[loc.bandIndex]?.elements?.[loc.elementIndex] : undefined;

// Put the converted table in place of the old one (the caller recorded the undo
// step) and select it; the section grows when the new table is taller
const replaceTableAt = (loc: TableLocation, element: DesignElement) => {
  const band = bands.value[loc.bandIndex];
  if (!band?.elements) return;
  band.elements[loc.elementIndex] = element;
  const bottom = Math.ceil(element.y + element.height);
  if (bottom > band.height) band.height = bottom;
  selectElement(loc.bandIndex, loc.elementIndex);
};

// "Typed by me": an empty table becomes an empty typed table; a table with data
// keeps what it shows now (headings, rows that fit on the page, totals, colours)
const convertTableToTyped = async (loc: TableLocation) => {
  const source = topLevelElementAt(loc);
  if (source?.type !== "table") return;
  const table = source as TableElement;
  let converted: CustomTableElement;
  if (!table.binding) {
    converted = emptyTypedTable(table, [1, 2, 3].map((n) => t("customTable.placeholderHeader", { n })));
  } else {
    let rows: DataRow[];
    try {
      rows = (await fetchTableRows(table.binding)).rows;
    } catch {
      notification.error(t("customTable.convertFailed"));
      return;
    }
    // The table may have changed while its rows were loading
    if (topLevelElementAt(loc) !== source) return;
    const result = typedTableFromData(table, rows, {
      maxHeight: getBandMaxHeight(loc.bandIndex) - table.y,
      totalLabel: t("dataTable.totals.label"),
      locale: locale.value,
    });
    converted = result.element;
    if (result.leftOut > 0) notification.warning(t("customTable.rowsLeftOut", result.leftOut));
  }
  saveStateToHistory();
  replaceTableAt(loc, converted);
  updateJRXML();
};

// "From project data": the typed cells are replaced (after asking), then the
// Configure popup picks the data. Data tables live in the Detail section only.
const convertTableToData = async (loc: TableLocation) => {
  const source = topLevelElementAt(loc);
  if (source?.type !== "customTable") return;
  if (bands.value[loc.bandIndex]?.type !== BAND_TYPE_CONSTANTS.DETAIL) {
    notification.warning(t("dataTable.onlyInDetail"));
    return;
  }
  const ok = await askConfirm(t("customTable.toDataTitle"), t("customTable.toDataMessage"));
  if (!ok || topLevelElementAt(loc) !== source) return;
  saveStateToHistory();
  editingElement.value = null;
  replaceTableAt(loc, emptyDataTable(source as CustomTableElement));
  updateJRXML();
  openTableConfig(loc);
};

// The switch in the table's properties
const setTableContent = (kind: "data" | "typed") => {
  if (!selectedElement.value) return;
  const { bandIndex, elementIndex, parentFrameIndex } = selectedElement.value;
  const loc = { bandIndex, elementIndex, parentFrameIndex };
  if (kind === "typed") convertTableToTyped(loc);
  else convertTableToData(loc);
};

// The Configure popup: for an existing table, or for a new one created on Apply
const tableConfig = ref<{
  visible: boolean;
  target: TableLocation | null;
  newAt: { bandIndex: number; y: number; pageIndex?: number } | null;
  // Source dragged onto the table, if it was opened by a drop
  sourceId?: string;
  columnKey?: string;
}>({ visible: false, target: null, newAt: null });

const tableConfigTable = computed(() => tableAt(tableConfig.value.target));
const tableConfigWidth = computed(() => {
  if (tableConfigTable.value?.width) return tableConfigTable.value.width;
  const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
  const sideMargin = 50;
  return Math.max(100, availableWidth - sideMargin * 2);
});

const openTableConfig = (
  target: TableLocation | null,
  options: {
    newAt?: { bandIndex: number; y: number; pageIndex?: number };
    sourceId?: string;
    columnKey?: string;
  } = {},
) => {
  // A project list's rows come from the project: nothing to set up (a source
  // dropped on it still replaces its data)
  const list = tableAt(target)?.binding?.list;
  if (list && !options.sourceId) {
    notification.info(t("projectList.noSetup", { list: t(`reportData.projectTables.${list}`) }));
    return;
  }
  tableConfig.value = {
    visible: true,
    target,
    newAt: options.newAt ?? null,
    sourceId: options.sourceId,
    columnKey: options.columnKey,
  };
};

const openTableConfigByUuid = (uuid: string) => {
  const location = findTableByUuid(uuid);
  if (!location) return;
  selectElement(location.bandIndex, location.elementIndex, false, location.parentFrameIndex);
  openTableConfig(location);
};

const openTableConfigForSelection = () => {
  if (!selectedElement.value) return;
  const { bandIndex, elementIndex, parentFrameIndex } = selectedElement.value;
  if (tableAt({ bandIndex, elementIndex, parentFrameIndex })) {
    openTableConfig({ bandIndex, elementIndex, parentFrameIndex });
  }
};

// Apply the popup: one undo step, whether the table is new or not
const applyTableConfig = (binding: TableDataBinding, rowCount: number) => {
  const { target, newAt } = tableConfig.value;
  let table = tableAt(target);
  let location = target;
  if (!table && !newAt) return;
  // A project list given a backend source is an ordinary data table from now on
  if (binding.list && !isProjectListSource(binding.sourceId)) delete binding.list;

  saveStateToHistory();
  if (!table && newAt) {
    const band = bands.value[newAt.bandIndex];
    if (!band) return;
    const availableWidth = Math.round(getFrameTemplateContext().availableWidth);
    const width = tableConfigWidth.value;
    table = {
      ...(createLibraryElement("table") as TableElement),
      uuid: crypto.randomUUID(),
      x: Math.round((availableWidth - width) / 2),
      y: newAt.y,
      width,
    };
    if (newAt.pageIndex !== undefined) table.pageIndex = newAt.pageIndex;
    band.elements.push(table);
    location = { bandIndex: newAt.bandIndex, elementIndex: band.elements.length - 1 };
  }
  if (!table || !location) return;

  // Columns narrower than the smallest column width: the table gets wider
  // (it may then reach past the page; the user decides what to show)
  const fitted = tableWidthFor(binding.columns.length, table.width);
  if (fitted > table.width) {
    table.width = fitted;
    binding.columns = evenColumnWidths(binding.columns, fitted);
  }
  table.binding = binding;
  // Barcodes need taller rows than text
  if (binding.columns.some((c) => tableColumnBarcode(c)) && (table.rowHeight ?? TABLE_ROW_HEIGHT) < TABLE_BARCODE_ROW_HEIGHT) {
    table.rowHeight = TABLE_BARCODE_ROW_HEIGHT;
  }
  table.height = tableHeight(binding, rowCount, table.headerHeight, table.rowHeight);

  // The table must still fit its section: moved up, or the section grows
  if (location.parentFrameIndex === undefined) {
    const plan = planDropInBand(location.bandIndex, table);
    if (plan.kind !== "tooTall") applyDropInBand(location.bandIndex, table, plan);
  }

  selectElement(location.bandIndex, location.elementIndex, false, location.parentFrameIndex);
  updateJRXML();
};

// ---- Charts: the Configure popup ----
const chartAt = (location: TableLocation | null): ChartElement | null => {
  const el = location ? elementAtLocation(location) : undefined;
  return el?.type === "chart" ? (el as ChartElement) : null;
};

const chartConfig = ref<{
  visible: boolean;
  target: TableLocation | null;
  // Source dragged onto the chart, if it was opened by a drop
  sourceId?: string;
  columnKey?: string;
}>({ visible: false, target: null });

const chartConfigElement = computed(() => chartAt(chartConfig.value.target));

const openChartConfig = (
  target: TableLocation,
  options: { sourceId?: string; columnKey?: string } = {},
) => {
  chartConfig.value = { visible: true, target, ...options };
};

// From the PDF preview's side panel: select the chart and open its popup
const openChartConfigByUuid = (uuid: string) => {
  const location = findElementByUuid(uuid);
  if (!location || !chartAt(location)) return;
  selectElement(location.bandIndex, location.elementIndex, false, location.parentFrameIndex);
  openChartConfig(location);
};

const openChartConfigForSelection = () => {
  if (!selectedElement.value) return;
  const { bandIndex, elementIndex, parentFrameIndex } = selectedElement.value;
  const location = { bandIndex, elementIndex, parentFrameIndex };
  if (chartAt(location)) openChartConfig(location);
};

// Apply the popup: one undo step
const applyChartConfig = (binding: ChartBinding) => {
  const location = chartConfig.value.target;
  const chart = chartAt(location);
  if (!chart || !location) return;
  saveStateToHistory();
  chart.binding = binding;
  selectElement(location.bandIndex, location.elementIndex, false, location.parentFrameIndex);
  updateJRXML();
};

// A chart's numbers arrived: its picture in the JRXML is redrawn
watch(chartDataVersion, () => updateJRXML());
// Barcodes are sized once their drawing library is in
watch(barcodeLibraryLoaded, () => updateJRXML());

// A source or column dropped from the "Report Data" list
const handleDataSourceDrop = (
  event: DragEvent,
  drag: Exclude<DataSourceDragPayload, { kind: "projectField" | "projectTable" }>,
  pageIndex?: number,
) => {
  const columnKey = drag.kind === "column" ? drag.column.key : undefined;

  // Onto a chart: its Configure popup opens with that source (and column)
  const chartEl = (event.target as HTMLElement)?.closest?.("[data-chart-uuid]") as HTMLElement | null;
  const chartLocation = chartEl ? findElementByUuid(chartEl.dataset.chartUuid || "") : null;
  if (chartLocation && chartAt(chartLocation)) {
    selectElement(chartLocation.bandIndex, chartLocation.elementIndex, false, chartLocation.parentFrameIndex);
    openChartConfig(chartLocation, { sourceId: drag.sourceId, columnKey });
    return;
  }

  // Dragged by its chart icon: a chart where it is dropped
  if (drag.kind === "source" && drag.asChart) {
    placeChartFromSource(event, pageIndex, drag);
    return;
  }

  const tableEl = (event.target as HTMLElement)?.closest?.("[data-table-uuid]") as HTMLElement | null;
  const location = tableEl ? findTableByUuid(tableEl.dataset.tableUuid || "") : null;
  const table = tableAt(location);

  if (table && location) {
    // One more column of the source the table already shows: added directly
    if (
      drag.kind === "column" &&
      table.binding?.sourceId === drag.sourceId
    ) {
      addColumnToTable(table, drag.column);
      return;
    }
    openTableConfig(location, { sourceId: drag.sourceId, columnKey });
    return;
  }

  // Dropped on empty space: shown as a table or as a chart, the user picks
  // (a table only in the Detail section of a normal page; a chart anywhere)
  const bandEl = (event.target as HTMLElement)?.closest?.(".band") as HTMLElement | null;
  const bandIndex = bandEl?.dataset.bandIndex !== undefined ? parseInt(bandEl.dataset.bandIndex, 10) : -1;
  const band = bands.value[bandIndex];
  const sheet = (event.target as HTMLElement)?.closest?.(".page-sheet") as HTMLElement | null;
  const sheetPage = sheet?.dataset.pageIndex !== undefined ? parseInt(sheet.dataset.pageIndex, 10) : undefined;
  const tableProblem =
    !band || band.type !== BAND_TYPE_CONSTANTS.DETAIL || !bandEl
      ? t("reportData.dropChoice.tableOnlyInDetail")
      : isSpecialPage(reportProperties.value, sheetPage ?? pageIndex)
        ? t("reportData.dropChoice.tableNotOnSpecialPage")
        : null;
  const y = bandEl ? Math.max(0, Math.round((event.clientY - bandEl.getBoundingClientRect().top) / zoomLevel.value)) : 0;
  // A table is what a dropped source usually becomes: no question when it can go here
  if (!tableProblem) {
    openTableConfig(null, { newAt: { bandIndex, y, pageIndex: sheetPage ?? pageIndex }, sourceId: drag.sourceId, columnKey });
    return;
  }
  // Where a table can't go: the choice says why, and offers a chart instead
  // (charts hidden for now: only why)
  if (!SHOW_CHARTS) {
    notification.warning(t("reportData.dropChoice.tableNotHere", { reason: tableProblem }));
    return;
  }
  dataDropChoice.value = {
    x: event.clientX,
    y: event.clientY,
    event,
    pageIndex: sheetPage ?? pageIndex,
    drag,
    tableProblem,
    tableAt: tableProblem ? null : { bandIndex, y, pageIndex: sheetPage ?? pageIndex },
  };
};

// The Table / Chart choice for a project table dropped on empty space
const dataDropChoice = ref<{
  x: number;
  y: number;
  event: DragEvent;
  pageIndex?: number;
  drag: Exclude<DataSourceDragPayload, { kind: "projectField" | "projectTable" }>;
  tableProblem: string | null;
  tableAt: { bandIndex: number; y: number; pageIndex?: number } | null;
} | null>(null);

const chooseDataDropKind = (kind: DataDropKind) => {
  const choice = dataDropChoice.value;
  dataDropChoice.value = null;
  if (!choice) return;
  const { drag } = choice;
  const columnKey = drag.kind === "column" ? drag.column.key : undefined;
  if (kind === "table") {
    // The table is made when its setup popup is applied
    if (!choice.tableAt) return;
    openTableConfig(null, { newAt: choice.tableAt, sourceId: drag.sourceId, columnKey });
    return;
  }
  placeChartFromSource(choice.event, choice.pageIndex, drag);
};

// A chart placed where a source was dropped (as the Chart tile would be),
// then its setup popup opens with that source
const placeChartFromSource = (
  event: DragEvent,
  pageIndex: number | undefined,
  drag: Exclude<DataSourceDragPayload, { kind: "projectField" | "projectTable" }>,
) => {
  const columnKey = drag.kind === "column" ? drag.column.key : undefined;
  const before = selectedElement.value;
  handleDrop(event, pageIndex, { type: "chart" });
  const placed = selectedElement.value;
  if (!placed || placed === before) return;
  const location = { bandIndex: placed.bandIndex, elementIndex: placed.elementIndex, parentFrameIndex: placed.parentFrameIndex };
  if (chartAt(location)) openChartConfig(location, { sourceId: drag.sourceId, columnKey });
};

const addColumnToTable = (table: TableElement, column: DataColumn) => {
  const binding = table.binding;
  if (!binding) return;
  if (binding.columns.some((c) => c.key === column.key)) {
    notification.info(t("dataTable.columnAlreadyShown", { column: column.label }));
    return;
  }
  saveStateToHistory();
  // No limit: a column narrower than the smallest width makes the table wider
  const columns = [...binding.columns, toColumnBinding(column, 0)];
  table.width = tableWidthFor(columns.length, table.width);
  binding.columns = evenColumnWidths(columns, table.width);
  updateJRXML();
};

// Handle the drag-leave event
const handleDragLeave = (event: DragEvent) => {
  // Check whether the paper area was actually left
  const paper = document.querySelector(".paper") as HTMLElement;
  if (paper && !paper.contains(event.relatedTarget as Node)) {
    highlightedBandIndex.value = null;
    dropTargetBlocked.value = false;
  }
};

const getDefaultElementProperties = (type: string): Partial<DesignElement> => {
  // Use the report's default font settings
  const defaultFontProps = {
    fontFamily:
      reportProperties.value?.defaultFont?.name ||
      FONT_CONSTANTS.DEFAULT_FONT_FAMILY,
    fontSize:
      reportProperties.value?.defaultFont?.size ||
      REPORT_CONSTANTS.DEFAULT_FONT_SIZE,
    isBold: false,
    isItalic: false,
    isUnderline: false,
  };

  // Calculate the available width of the report page
  const calculateAvailableWidth = () => {
    const pageWidth =
      reportProperties.value?.pageWidth || REPORT_CONSTANTS.DEFAULT_PAGE_WIDTH;
    const leftMargin =
      reportProperties.value?.leftMargin || REPORT_CONSTANTS.DEFAULT_MARGIN;
    const rightMargin =
      reportProperties.value?.rightMargin || REPORT_CONSTANTS.DEFAULT_MARGIN;
    return Math.round(pageWidth - leftMargin - rightMargin);
  };

  switch (type) {
    case "textField":
      return {
        expression: `"${t("properties.defaultTextFieldExpression")}"`,
        evaluationTime: "Now",
        pattern: "",
        isBlankWhenNull: false,
        ...defaultFontProps,
        textAlignment: "Left",
        verticalAlignment: "Top",
      };
    case "image":
      return {
        imageExpression: "",
      };
    case "line":
      return { lineDirection: "TopDown", lineWidth: 1, height: 1 };
    case "rectangle":
      return {
        mode: "Transparent",
        border: "1px solid #ccc", // Add a default border for rectangle elements
      };
    case "frame":
      // A new Box starts with a thin light border so it can be seen (and is
      // printed); a fresh object each time, since border edits change it in place
      return { box: applyBorderPreset(undefined, "light") };
    case "table":
      return {
        width: calculateAvailableWidth(),
      };
    default:
      return {};
  }
};

// Guard flag to prevent drag/resize release from inadvertently unselecting the active element
const isJustDraggedOrResized = ref(false);

// Select a band
const selectBand = (index: number) => {
  if (isJustDraggedOrResized.value) {
    return;
  }
  setDesignAreaFocused();
  selectedBandIndex.value = index;
  selectedElement.value = null;
  selectedElements.value = []; // Clear the multi-selection
  // Update the last-clicked band index
  lastClickedBandIndex.value = index;
  // Automatically switch to the properties tab
  rightPanelTab.value = "properties";
};

// Select an element
const selectElement = (
  bandIndex: number,
  elementIndex: number,
  isMultiSelect = false,
  parentFrameIndex?: number,
) => {
  // A Location's map or address: the whole Location is selected (it is one
  // element; its panel styles the map and the address)
  if (parentFrameIndex !== undefined && isLocationElement(bands.value[bandIndex]?.elements[parentFrameIndex])) {
    elementIndex = parentFrameIndex;
    parentFrameIndex = undefined;
  }

  // Get the element reference in order to obtain its UUID
  const band = bands.value[bandIndex];
  let element;

  if (parentFrameIndex !== undefined) {
    const frame = band?.elements[parentFrameIndex] as FrameElement;
    if (frame && frame.type === "frame" && frame.elements) {
      element = frame.elements[elementIndex];
    }
  } else {
    element = band?.elements[elementIndex];
  }

  const uuid = element?.uuid;
  // The watermark is edited only in its panel: show it (even from the AI tab)
  if (isWatermark(element)) rightPanelTab.value = "properties";
  // Library tiles clicked next add to this element's page
  if (band?.type === BAND_TYPE_CONSTANTS.DETAIL) {
    const onPage = parentFrameIndex !== undefined ? band.elements[parentFrameIndex] : element;
    lastClickedPageIndex.value = onPage?.pageIndex ?? 0;
  }

  // Quickly update the selection state, avoiding unnecessary DOM operations
  if (isMultiSelect) {
    // Multi-select mode
    const existingIndex = selectedElements.value.findIndex(
      (el) =>
        el.bandIndex === bandIndex &&
        el.elementIndex === elementIndex &&
        el.parentFrameIndex === parentFrameIndex,
    );

    if (existingIndex !== -1) {
      // If the element is already selected, deselect it
      selectedElements.value.splice(existingIndex, 1);
    } else {
      // Add it to the multi-selection list
      selectedElements.value.push({
        bandIndex,
        elementIndex,
        parentFrameIndex,
        uuid,
      });
    }

    // If nothing is selected anymore, clear selectedElement
    if (selectedElements.value.length === 0) {
      selectedElement.value = null;
    } else {
      // Use the last-selected element as the current selection
      const lastSelected =
        selectedElements.value[selectedElements.value.length - 1];
      if (lastSelected) {
        selectedElement.value = {
          bandIndex: lastSelected.bandIndex,
          elementIndex: lastSelected.elementIndex,
          parentFrameIndex: lastSelected.parentFrameIndex,
          uuid: lastSelected.uuid,
        };
      }
    }
  } else {
    // Single-select mode
    selectedElement.value = { bandIndex, elementIndex, parentFrameIndex, uuid };
    selectedElements.value = [
      { bandIndex, elementIndex, parentFrameIndex, uuid },
    ]; // Clear the multi-selection list, keeping only the currently selected element
  }

  selectedBandIndex.value = null;

  if (element && !element.box && !isWatermark(element)) {
    initBox(element);
  }

  // Removed the expensive DOM queries and animation effects; selection state is now managed via Vue's reactivity system and CSS classes
};

// Clear all elements: every element goes, page border and watermark included;
// the pages and page settings stay. One undo step.
const hasClearableElements = computed(() => bands.value.some((band) => (band.elements ?? []).length > 0));
const clearAllElements = async (): Promise<void> => {
  if (readOnlyTemplate.value) return;
  if (!hasClearableElements.value) {
    notification.info(t("editor.clearAll.nothing"));
    return;
  }
  const ok = await askConfirm(t("editor.clearAll.title"), t("editor.clearAll.message"), {
    confirmText: t("editor.clearAll.confirm"),
    danger: true,
  });
  if (!ok) return;
  reportStore.saveStateToHistory();
  for (const band of bands.value) {
    band.elements = [];
  }
  clearSelection();
  reportStore.updateJrxml();
  notification.success(t("editor.clearAll.done"));
};

// Clear all selections
const clearSelection = () => {
  selectedElement.value = null;
  selectedElements.value = [];
  selectedBandIndex.value = null;
};

// Select elements within a marquee (rubber-band) rectangle
// Select an element asked for by uuid (a contents row's heading) and bring it into view
watch(
  () => selectionStore.revealUuid,
  (uuid) => {
    if (!uuid) return;
    selectionStore.revealUuid = null;
    for (const [bandIndex, band] of bands.value.entries()) {
      for (const [elementIndex, el] of (band.elements ?? []).entries()) {
        if (el.uuid === uuid) {
          selectElement(bandIndex, elementIndex);
        } else if (el.type === "frame") {
          const inner = (el.elements ?? []).findIndex((c) => c.uuid === uuid);
          if (inner === -1) continue;
          selectElement(bandIndex, inner, false, elementIndex);
        } else continue;
        nextTick(() =>
          document
            .querySelector(`[data-element-uuid="${CSS.escape(uuid)}"]`)
            ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center", inline: "nearest" }),
        );
        return;
      }
    }
  },
);

// Cache the event handler functions to avoid recreating them
let cachedMouseMoveHandler: ((e: MouseEvent) => void) | null = null;
let cachedMouseUpHandler: ((e: MouseEvent) => void) | null = null;
// The pages scrolling under the element being moved (wheel or edge auto-scroll)
let elementDragScroll: DragScrollSession | null = null;

// Detect target band and sheet under coordinates (combines elementFromPoint with geometric fallback)
// The page sheet and band at a screen point, found from their positions on screen.
// Not from what is drawn there: while dragging, that is usually the dragged
// element itself, which still sits in its old band.
const getTargetBandAndSheetUnderPoint = (clientX: number, clientY: number) => {
  const sheets = Array.from(document.querySelectorAll<HTMLElement>(".page-sheet"));
  const sheetUnderMouse =
    sheets.find((sheet) => {
      const rect = sheet.getBoundingClientRect();
      return (
        clientX >= rect.left &&
        clientX < rect.right &&
        clientY >= rect.top &&
        clientY < rect.bottom
      );
    }) ??
    sheets.find((sheet) => {
      const rect = sheet.getBoundingClientRect();
      return clientY >= rect.top && clientY < rect.bottom;
    }) ??
    sheets[0] ??
    null;

  let bandUnderMouse: HTMLElement | null = null;
  if (sheetUnderMouse) {
    const bandEls = Array.from(sheetUnderMouse.querySelectorAll<HTMLElement>(".band"));
    // Bands are stacked; a point on the line between two belongs to the lower
    // one, so an element snapped to a band's bottom edge moves into the next band
    bandUnderMouse =
      bandEls.find((bandEl) => {
        const rect = bandEl.getBoundingClientRect();
        return clientY >= rect.top && clientY < rect.bottom;
      }) ?? null;
    if (!bandUnderMouse && bandEls.length > 0) {
      // Above the first band or below the last (in the margins): the nearest one
      const first = bandEls[0]!;
      bandUnderMouse =
        clientY < first.getBoundingClientRect().top ? first : bandEls[bandEls.length - 1]!;
    }
  }

  return { bandUnderMouse, sheetUnderMouse };
};

// Start dragging an element
// Drag an item inside its box, kept within the box's edges
const startDraggingInsideBox = (
  event: MouseEvent,
  element: DesignElement,
  bandIndex: number,
  boxIndex: number,
) => {
  const box = bands.value[bandIndex]!.elements[boxIndex] as FrameElement;
  const zoom = zoomLevel.value;
  const startX = event.clientX;
  const startY = event.clientY;
  const origX = element.x;
  const origY = element.y;
  const snapContext = buildSnapContext(
    bandIndex,
    getEventPageIndex(event, element),
    boxIndex,
    element,
  );

  // Undo snapshot before the item moves (a drag only starts after the mouse moved)
  saveStateToHistory();
  isDraggingOrResizing.value = true;

  let lastMove: MouseEvent = event;
  // The pages may scroll under the item (wheel, or the pointer at an edge)
  const scroll = startDragScrolling({ onScroll: () => frameMove(lastMove) });

  const onMove = (e: MouseEvent) => {
    const options = getSnapOptions(e, snapContext);
    const scrolled = scroll.offset();
    const snapped = snapMove(
      {
        x: origX + (e.clientX - startX + scrolled.x) / zoom,
        y: origY + (e.clientY - startY + scrolled.y) / zoom,
        width: element.width,
        height: element.height,
      },
      snapContext.targets,
      options,
    );
    const position = clampPositionInBox({ ...element, ...snapped }, box);
    element.x = position.x;
    element.y = position.y;
    showSnapGuides(snapContext, snapped.guides, options);
  };
  const frameMove = throttleToAnimationFrame(onMove);
  const onMouseMove = (e: MouseEvent) => {
    lastMove = e;
    scroll.pointer(e.clientX, e.clientY);
    frameMove(e);
  };

  const onUp = () => {
    frameMove.flush();
    scroll.stop();
    clearAlignmentLines();
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onUp);
    isDraggingOrResizing.value = false;
    isJustDraggedOrResized.value = true;
    setTimeout(() => {
      isJustDraggedOrResized.value = false;
    }, 150);
    updateJRXML();
  };

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onUp);
};

// The page sheet a mouse event happened on (detail content is per page)
const getEventPageIndex = (event: Event, element?: DesignElement): number => {
  const sheet = (event.target as HTMLElement | null)?.closest?.(
    ".page-sheet",
  ) as HTMLElement | null;
  if (sheet?.dataset.pageIndex !== undefined) {
    return parseInt(sheet.dataset.pageIndex, 10);
  }
  return element?.pageIndex ?? 0;
};

// Run a mouse-move handler at most once per screen frame, with the latest event:
// the canvas never does more work than it can draw. `flush` applies a pending
// move at once (call it on mouse-up so the final position is the last one).
const throttleToAnimationFrame = (handler: (e: MouseEvent) => void) => {
  let pending: MouseEvent | null = null;
  let frame = 0;
  const flush = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (pending) {
      const e = pending;
      pending = null;
      handler(e);
    }
  };
  const onMove = (e: MouseEvent) => {
    pending = e;
    if (!frame) frame = requestAnimationFrame(flush);
  };
  return Object.assign(onMove, { flush });
};

const startDragging = (
  event: MouseEvent,
  bandIndex: number,
  elementIndex: number,
  parentFrameIndex?: number,
) => {
  event.stopPropagation();
  selectElement(bandIndex, elementIndex, false, parentFrameIndex);

  const band = bands.value[bandIndex];
  let draggedElement: DesignElement | undefined;

  if (parentFrameIndex !== undefined) {
    const frame = band?.elements[parentFrameIndex] as FrameElement;
    if (frame && frame.type === "frame" && frame.elements) {
      draggedElement = frame.elements[elementIndex];
    }
  } else {
    draggedElement = band?.elements[elementIndex];
  }

  // A ready-made box's own parts move only within the box; a drag never pulls
  // them out. Other items in a box can be dragged anywhere.
  if (draggedElement && parentFrameIndex !== undefined && isBoxPart(draggedElement)) {
    startDraggingInsideBox(event, draggedElement, bandIndex, parentFrameIndex);
    return;
  }

  if (draggedElement) {
    const currentZoom = zoomLevel.value;

    const targetSheet =
      ((event.target as HTMLElement)?.closest(".page-sheet") as HTMLElement) ||
      (document.querySelector(".page-sheet") as HTMLElement) ||
      (document.querySelector(".paper") as HTMLElement);
    let sourcePageIndex = 0;
    if (targetSheet && targetSheet.dataset.pageIndex !== undefined) {
      sourcePageIndex = parseInt(targetSheet.dataset.pageIndex, 10);
    } else if ((draggedElement as any).pageIndex !== undefined) {
      sourcePageIndex = (draggedElement as any).pageIndex;
    }

    draggingInfo.value = {
      bandIndex,
      elementIndex,
      parentFrameIndex,
      startX: event.clientX,
      startY: event.clientY,
      origElementX: draggedElement.x,
      origElementY: draggedElement.y,
      lastTargetBandIndex: bandIndex,
      sourcePageIndex,
      lastTargetPageIndex: sourcePageIndex,
    };

    // Undo snapshot before the element moves (a drag only starts after the
    // mouse has moved, so plain clicks add no undo step)
    saveStateToHistory();

    isDraggingOrResizing.value = true;

    // Drop handlers left over from a drag whose mouse-up was missed
    if (cachedMouseMoveHandler) {
      document.removeEventListener("mousemove", cachedMouseMoveHandler);
      cachedMouseMoveHandler = null;
    }
    if (cachedMouseUpHandler) {
      document.removeEventListener("mouseup", cachedMouseUpHandler);
      cachedMouseUpHandler = null;
    }
    elementDragScroll?.stop();

    // What the element can snap to; the other elements stay put during the drag
    const snapContext = buildSnapContext(
      bandIndex,
      sourcePageIndex,
      parentFrameIndex,
      draggedElement,
    );

    {
      const applyDragMove = (e: MouseEvent) => {
        if (draggingInfo.value) {
          const currentBand = bands.value[draggingInfo.value.bandIndex];
          let currentElement: DesignElement | undefined;

          if (draggingInfo.value.parentFrameIndex !== undefined) {
            const frame =
              currentBand?.elements[draggingInfo.value.parentFrameIndex];
            if (frame && frame.type === "frame" && frame.elements) {
              currentElement = frame.elements[draggingInfo.value.elementIndex];
            }
          } else {
            currentElement =
              currentBand?.elements[draggingInfo.value.elementIndex];
          }

          const pageIndex = draggingInfo.value.sourcePageIndex ?? currentElement?.pageIndex ?? 0;
          const special = draggingInfo.value.parentFrameIndex === undefined
            ? specialPageArea(reportProperties.value, pageIndex)
            : null;
          let containerWidth = special
            ? special.width
            : draggingInfo.value.parentFrameIndex !== undefined
            ? (currentBand?.elements[draggingInfo.value.parentFrameIndex] as FrameElement)?.width ?? paperWidth.value
            : paperWidth.value -
              (reportProperties.value?.leftMargin || 0) -
              (reportProperties.value?.rightMargin || 0);

          if (currentBand && currentElement) {
            const currentZoom = zoomLevel.value;

            // Direct delta from starting mouse position (1:1 cursor following,
            // zero jitter), plus how far the pages scrolled under it meanwhile
            const scrolled = elementDragScroll?.offset() ?? { x: 0, y: 0 };
            const deltaX =
              (e.clientX - draggingInfo.value.startX + scrolled.x) / currentZoom;
            const deltaY =
              (e.clientY - draggingInfo.value.startY + scrolled.y) / currentZoom;

            // Snap: line up with other elements first, else the grid
            const snapOptions = getSnapOptions(e, snapContext);
            const snapped = snapMove(
              {
                x: (draggingInfo.value.origElementX ?? 0) + deltaX,
                y: (draggingInfo.value.origElementY ?? 0) + deltaY,
                width: currentElement.width,
                height: currentElement.height,
              },
              snapContext.targets,
              snapOptions,
            );
            let newX = snapped.x;
            const newY = snapped.y;

            // Inside band, constrain X coordinate to container width
            if (draggingInfo.value.parentFrameIndex === undefined) {
              newX = Math.max(
                0,
                Math.min(newX, containerWidth - currentElement.width),
              );
            }

            currentElement.x = Math.round(newX);
            currentElement.y = Math.round(newY);
            showSnapGuides(snapContext, snapped.guides, snapOptions);

            // Target band and sheet detection:
            // Use the visual position of the element's top to prevent accidental reparenting
            // when grabbing the lower portion of a tall or overflowing element
            const sourceSheet =
              document.querySelector(
                `.page-sheet[data-page-index="${draggingInfo.value.sourcePageIndex}"]`,
              ) ||
              document.querySelector(".page-sheet") ||
              document.querySelector(".paper");
            const sourceBandEl = sourceSheet?.querySelector(
              `.band[data-band-index="${draggingInfo.value.bandIndex}"]`,
            ) as HTMLElement | null;

            let checkY = e.clientY;
            if (sourceBandEl) {
              const sRect = sourceBandEl.getBoundingClientRect();
              checkY = sRect.top + newY * currentZoom;
            }

            const { bandUnderMouse, sheetUnderMouse } =
              getTargetBandAndSheetUnderPoint(e.clientX, checkY);

            let targetBandIndex = draggingInfo.value.bandIndex;
            if (
              bandUnderMouse &&
              bandUnderMouse.dataset.bandIndex !== undefined
            ) {
              targetBandIndex = parseInt(bandUnderMouse.dataset.bandIndex, 10);
              highlightedBandIndex.value = targetBandIndex;
              draggingInfo.value.lastTargetBandIndex = targetBandIndex;
            }

            if (
              sheetUnderMouse &&
              sheetUnderMouse.dataset.pageIndex !== undefined
            ) {
              draggingInfo.value.lastTargetPageIndex = parseInt(
                sheetUnderMouse.dataset.pageIndex,
                10,
              );
            }

            // Display coordinates relative to target band
            let relativeX = Math.max(0, Math.round(newX));
            let relativeY = Math.round(newY);

            if (
              bandUnderMouse &&
              targetBandIndex !== draggingInfo.value.bandIndex
            ) {
              const sourceSheet =
                document.querySelector(
                  `.page-sheet[data-page-index="${draggingInfo.value.sourcePageIndex}"]`,
                ) ||
                document.querySelector(".page-sheet") ||
                document.querySelector(".paper");
              const sourceBandEl = sourceSheet?.querySelector(
                `.band[data-band-index="${draggingInfo.value.bandIndex}"]`,
              ) as HTMLElement | null;
              if (sourceBandEl) {
                const sourceRect = sourceBandEl.getBoundingClientRect();
                const targetRect = bandUnderMouse.getBoundingClientRect();
                relativeY = Math.round(
                  newY + (sourceRect.top - targetRect.top) / currentZoom,
                );
              }
            }
            if (relativeY < 0) relativeY = 0;

            // Red target band when the element is too tall for it (the drop
            // would be refused); not when it lands in a box in that band
            dropTargetBlocked.value =
              targetBandIndex !== draggingInfo.value.bandIndex &&
              !isOverBox(targetBandIndex, currentElement, relativeX, relativeY, draggingInfo.value.lastTargetPageIndex) &&
              planDropInBand(targetBandIndex, {
                y: relativeY,
                height: currentElement.height,
              }).kind === "tooTall";

            const targetBand = bands.value[targetBandIndex];
            const bandName = targetBand
              ? getBandDisplayName(targetBand.type) + " - "
              : "";

            dragCoordinates.value = {
              x: relativeX,
              y: relativeY,
              visible: true,
              bandName,
            };

            const coordinatesElement = document.querySelector(
              ".coordinates-display",
            ) as HTMLElement;
            if (coordinatesElement) {
              coordinatesElement.style.left = e.clientX + 10 + "px";
              coordinatesElement.style.top = e.clientY - 30 + "px";
            }
          }
        }
      };
      const frameMove = throttleToAnimationFrame(applyDragMove);
      // The wheel or the pointer at an edge scrolls the pages; the element
      // follows the pointer over the pages that come into view
      let lastMove: MouseEvent = event;
      const dragScroll = startDragScrolling({ onScroll: () => frameMove(lastMove) });
      elementDragScroll = dragScroll;
      cachedMouseMoveHandler = (e: MouseEvent) => {
        lastMove = e;
        dragScroll.pointer(e.clientX, e.clientY);
        frameMove(e);
      };

      cachedMouseUpHandler = (e: MouseEvent) => {
        // Apply the last mouse move before reading the final position
        frameMove.flush();
        dragScroll.stop();
        if (elementDragScroll === dragScroll) elementDragScroll = null;
        if (draggingInfo.value) {
          const currentBand = bands.value[draggingInfo.value.bandIndex];
          let currentElement: DesignElement | undefined;

          if (draggingInfo.value.parentFrameIndex !== undefined) {
            if (
              currentBand &&
              currentBand.elements &&
              currentBand.elements[draggingInfo.value.parentFrameIndex]
            ) {
              const frame =
                currentBand.elements[draggingInfo.value.parentFrameIndex];
              if (frame && frame.type === "frame" && frame.elements) {
                currentElement =
                  frame.elements[draggingInfo.value.elementIndex];
              }
            }
          } else {
            if (currentBand && currentBand.elements) {
              currentElement =
                currentBand.elements[draggingInfo.value.elementIndex];
            }
          }

          if (currentBand && currentElement) {
            const currentZoom = zoomLevel.value;
            const sourcePageIndex = draggingInfo.value.sourcePageIndex ?? 0;

            const sourceSheet =
              document.querySelector(
                `.page-sheet[data-page-index="${draggingInfo.value.sourcePageIndex}"]`,
              ) ||
              document.querySelector(".page-sheet") ||
              document.querySelector(".paper");
            const sourceBandEl =
              (sourceSheet?.querySelector(
                `.band[data-band-index="${draggingInfo.value.bandIndex}"]`,
              ) as HTMLElement | null) ||
              (document.querySelectorAll(".band")[
                draggingInfo.value.bandIndex
              ] as HTMLElement | undefined);

            let checkY = e.clientY;
            if (sourceBandEl) {
              const sRect = sourceBandEl.getBoundingClientRect();
              checkY = sRect.top + currentElement.y * currentZoom;
            }

            // Target band and sheet identification
            const { bandUnderMouse, sheetUnderMouse } =
              getTargetBandAndSheetUnderPoint(e.clientX, checkY);

            let targetBandIndex =
              draggingInfo.value.lastTargetBandIndex ??
              draggingInfo.value.bandIndex;
            if (
              bandUnderMouse &&
              bandUnderMouse.dataset.bandIndex !== undefined
            ) {
              targetBandIndex = parseInt(bandUnderMouse.dataset.bandIndex, 10);
            }

            let targetSheetPageIndex =
              draggingInfo.value.lastTargetPageIndex ??
              draggingInfo.value.sourcePageIndex ??
              0;
            if (
              sheetUnderMouse &&
              sheetUnderMouse.dataset.pageIndex !== undefined
            ) {
              targetSheetPageIndex = parseInt(
                sheetUnderMouse.dataset.pageIndex,
                10,
              );
            }

            const targetBand = bands.value[targetBandIndex];

            // Source parent coordinates if inside a frame
            let sourceParentRelX = 0;
            let sourceParentRelY = 0;
            if (draggingInfo.value.parentFrameIndex !== undefined) {
              const frame =
                bands.value[draggingInfo.value.bandIndex]?.elements[
                  draggingInfo.value.parentFrameIndex
                ];
              if (frame) {
                sourceParentRelX = frame.x;
                sourceParentRelY = frame.y;
              }
            }

            const elementRelSourceBandX = sourceParentRelX + currentElement.x;
            const elementRelSourceBandY = sourceParentRelY + currentElement.y;

            const targetSheetEl =
              document.querySelector(
                `.page-sheet[data-page-index="${targetSheetPageIndex}"]`,
              ) ||
              document.querySelector(".page-sheet") ||
              document.querySelector(".paper");

            const targetBandEl =
              (targetSheetEl?.querySelector(
                `.band[data-band-index="${targetBandIndex}"]`,
              ) as HTMLElement) ||
              document.querySelectorAll(".band")[targetBandIndex];

            let elementRelTargetBandX = elementRelSourceBandX;
            let elementRelTargetBandY = elementRelSourceBandY;

            if (
              sourceBandEl &&
              targetBandEl &&
              (draggingInfo.value.bandIndex !== targetBandIndex ||
                sourcePageIndex !== targetSheetPageIndex)
            ) {
              const sourceBandRect = sourceBandEl.getBoundingClientRect();
              const targetBandRect = targetBandEl.getBoundingClientRect();
              const bandOffsetY =
                (sourceBandRect.top - targetBandRect.top) / currentZoom;
              elementRelTargetBandY = elementRelSourceBandY + bandOffsetY;
            }

            // Find target frame within target band (if dropped inside a frame).
            // Frames themselves are never nested: selection only supports one frame level.
            let targetFrameIndex = -1;
            if (
              canGoInBox(currentElement, targetBand?.type === BAND_TYPE_CONSTANTS.DETAIL ? targetSheetPageIndex : undefined) &&
              !(currentElement.type === "contentsList" && currentElement.list.continues) &&
              targetBand &&
              targetBand.elements
            ) {
              for (let i = targetBand.elements.length - 1; i >= 0; i--) {
                if (
                  targetBandIndex === draggingInfo.value.bandIndex &&
                  draggingInfo.value.parentFrameIndex === undefined &&
                  i === draggingInfo.value.elementIndex
                ) {
                  continue;
                }

                const el = targetBand.elements[i];
                if (!el) continue;
                // Only the boxes on the page it is dropped on (a cover's design
                // box must not catch what is dropped on another page)
                if (targetBand.type === BAND_TYPE_CONSTANTS.DETAIL && (el.pageIndex ?? 0) !== targetSheetPageIndex) continue;
                // (not a Location: it holds only its map and address)
                if (el.type === "frame" && !isLocationElement(el)) {
                  const centerX =
                    elementRelTargetBandX + currentElement.width / 2;
                  const centerY =
                    elementRelTargetBandY + currentElement.height / 2;

                  if (
                    centerX >= el.x &&
                    centerX <= el.x + el.width &&
                    centerY >= el.y &&
                    centerY <= el.y + el.height
                  ) {
                    targetFrameIndex = i;
                    break;
                  }
                }
              }
            }

            const isSameBand = draggingInfo.value.bandIndex === targetBandIndex;
            const isSameFrame =
              draggingInfo.value.parentFrameIndex ===
              (targetFrameIndex === -1 ? undefined : targetFrameIndex);
            const isSamePage = sourcePageIndex === targetSheetPageIndex;

            // Y was snapped in the source band; snap it again to the grid of the
            // band it lands in (bands start at different heights; X is shared)
            const landingGrid = getSnapOptions(e, {
              grid: gridStepFor(targetBandIndex, targetSheetPageIndex),
              offset: { x: 0, y: 0 },
            }).grid;
            if (landingGrid && !isSameBand) {
              elementRelTargetBandY = snapToGrid(elementRelTargetBandY, landingGrid.y);
            }

            // Landing in a band (not in a box): it must fit, growing the band up
            // to its maximum if needed. Too tall for another band: refused.
            const bandPlan =
              targetFrameIndex === -1 && targetBand
                ? planDropInBand(targetBandIndex, {
                    y: elementRelTargetBandY,
                    height: currentElement.height,
                    pageIndex: targetSheetPageIndex,
                  })
                : null;
            // A page number or project-data table can't go on a cover or contents page
            const specialRefusal =
              targetBand?.type === BAND_TYPE_CONSTANTS.DETAIL &&
              targetFrameIndex === -1 &&
              targetSheetPageIndex !== (currentElement.pageIndex ?? 0)
                ? pageProblem(currentElement, targetSheetPageIndex)
                : null;

            if (specialRefusal || (bandPlan?.kind === "tooTall" && !isSameBand)) {
              currentElement.x = draggingInfo.value.origElementX ?? currentElement.x;
              currentElement.y = draggingInfo.value.origElementY ?? currentElement.y;
              if (specialRefusal) warnSpecialPageProblem(specialRefusal);
              else if (bandPlan?.kind === "tooTall") warnTooTallForBand(targetBandIndex, currentElement.height, bandPlan.maxHeight);
              selectElement(
                draggingInfo.value.bandIndex,
                draggingInfo.value.elementIndex,
                false,
                draggingInfo.value.parentFrameIndex,
              );
            } else if ((!isSameBand || !isSameFrame) && targetBand) {
              // Reparenting
              let targetFrame: FrameElement | null = null;
              if (targetFrameIndex !== -1) {
                targetFrame = targetBand.elements[
                  targetFrameIndex
                ] as FrameElement;
              }

              // Remove from source
              let element: DesignElement | undefined;
              if (draggingInfo.value.parentFrameIndex !== undefined) {
                const frame = bands.value[draggingInfo.value.bandIndex]
                  ?.elements[
                  draggingInfo.value.parentFrameIndex
                ] as FrameElement;
                if (frame && frame.elements) {
                  element = frame.elements.splice(
                    draggingInfo.value.elementIndex,
                    1,
                  )[0];
                }
              } else {
                element = bands.value[
                  draggingInfo.value.bandIndex
                ]?.elements.splice(draggingInfo.value.elementIndex, 1)[0];
              }

              if (element) {
                if (targetFrame) {
                  if (!targetFrame.elements) targetFrame.elements = [];
                  element.x = Math.round(elementRelTargetBandX - targetFrame.x);
                  element.y = Math.round(elementRelTargetBandY - targetFrame.y);
                  element.x = Math.max(0, element.x);
                  element.y = Math.max(0, element.y);
                  if (element.x + element.width > targetFrame.width)
                    element.x = Math.max(0, targetFrame.width - element.width);
                  if (element.y + element.height > targetFrame.height)
                    element.y = Math.max(
                      0,
                      targetFrame.height - element.height,
                    );
                  delete (element as any).pageIndex;

                  targetFrame.elements.push(element);
                  selectElement(
                    targetBandIndex,
                    targetFrame.elements.length - 1,
                    false,
                    targetFrameIndex,
                  );
                } else {
                  element.x = Math.max(0, Math.round(elementRelTargetBandX));
                  if (bandPlan && bandPlan.kind !== "tooTall") {
                    applyDropInBand(targetBandIndex, element, bandPlan);
                  } else {
                    element.y = Math.max(0, Math.round(elementRelTargetBandY));
                  }

                  if (targetBand.type === BAND_TYPE_CONSTANTS.DETAIL) {
                    (element as any).pageIndex = targetSheetPageIndex;
                  } else {
                    delete (element as any).pageIndex;
                  }

                  targetBand.elements.push(element);
                  selectElement(
                    targetBandIndex,
                    targetBand.elements.length - 1,
                  );
                }
              }
            } else {
              // Within the same container
              const movedAcrossPages =
                isSameBand &&
                !isSamePage &&
                currentBand.type === BAND_TYPE_CONSTANTS.DETAIL;
              if (movedAcrossPages) {
                (currentElement as any).pageIndex = targetSheetPageIndex;
              }
              currentElement.x = Math.max(0, Math.round(currentElement.x));
              if (bandPlan && bandPlan.kind !== "tooTall") {
                // Kept inside its band (moved up, or the band grows)
                applyDropInBand(targetBandIndex, currentElement, bandPlan);
              } else {
                currentElement.y = Math.max(
                  0,
                  Math.round(movedAcrossPages ? elementRelTargetBandY : currentElement.y),
                );
              }

              // Ensure the element remains selected after moving within the same container
              selectElement(
                draggingInfo.value.bandIndex,
                draggingInfo.value.elementIndex,
                false,
                draggingInfo.value.parentFrameIndex,
              );
            }

            if (targetSheetPageIndex >= pageCount.value) {
              pageCount.value = targetSheetPageIndex + 1;
            }
          }
        }

        // Clear highlight and coordinate display
        highlightedBandIndex.value = null;
        dropTargetBlocked.value = false;
        dragCoordinates.value.visible = false;
        clearAlignmentLines();
        draggingInfo.value = null;
        isDraggingOrResizing.value = false;
        isJustDraggedOrResized.value = true;
        setTimeout(() => {
          isJustDraggedOrResized.value = false;
        }, 150);

        // Remove event listeners
        if (cachedMouseMoveHandler) {
          document.removeEventListener("mousemove", cachedMouseMoveHandler);
          cachedMouseMoveHandler = null;
        }
        if (cachedMouseUpHandler) {
          document.removeEventListener("mouseup", cachedMouseUpHandler);
          cachedMouseUpHandler = null;
        }

        // Update JRXML
        updateJRXML();
      };
    }

    // Add the event listeners
    document.addEventListener("mousemove", cachedMouseMoveHandler);
    document.addEventListener("mouseup", cachedMouseUpHandler);

    // Immediately fire a mousemove event once, so the element follows the mouse right away
    setTimeout(() => {
      if (cachedMouseMoveHandler) {
        cachedMouseMoveHandler(event);
      }
    }, 0);
  }
};

// Delete an element
const deleteElement = () => {
  // Check whether any elements are selected
  if (selectedElements.value && selectedElements.value.length > 0) {
    // Delete multiple selected elements
    saveStateToHistory();

    // Delete from last to first to avoid index-shift issues; items inside
    // boxes first, since removing an item of the band moves the boxes after it
    const sortedElements = [...selectedElements.value].sort((a, b) => {
      if (a.bandIndex !== b.bandIndex) {
        return b.bandIndex - a.bandIndex; // Descending by band index
      }
      const inBox = (s: typeof a) => (s.parentFrameIndex !== undefined ? 1 : 0);
      if (inBox(a) !== inBox(b)) return inBox(b) - inBox(a);
      if (a.parentFrameIndex !== b.parentFrameIndex) return (b.parentFrameIndex ?? 0) - (a.parentFrameIndex ?? 0);
      return b.elementIndex - a.elementIndex; // Descending by element index
    });

    // Delete the elements
    sortedElements.forEach(({ bandIndex, elementIndex, parentFrameIndex }) => {
      const band = bands.value[bandIndex];
      if (band && band.elements) {
        if (parentFrameIndex !== undefined) {
          // Delete an element inside a Frame
          const frame = band.elements[parentFrameIndex];
          if (frame && frame.type === "frame" && frame.elements) {
            frame.elements.splice(elementIndex, 1);
          }
        } else {
          // Delete an element inside a Band
          band.elements.splice(elementIndex, 1);
        }
      }
    });

    // Clear the selection list
    selectedElements.value = [];
    selectedElement.value = null;
  } else if (selectedElement.value) {
    // Delete a single selected element (original logic)
    saveStateToHistory();
    const { bandIndex, elementIndex, parentFrameIndex } = selectedElement.value;
    const band = bands.value[bandIndex];
    if (band && band.elements) {
      if (parentFrameIndex !== undefined) {
        // Delete an element inside a Frame
        const frame = band.elements[parentFrameIndex];
        if (frame && frame.type === "frame" && frame.elements) {
          frame.elements.splice(elementIndex, 1);
        }
      } else {
        band.elements.splice(elementIndex, 1);
      }
      selectedElement.value = null;
    }
  }
};

// Start editing static text
const startEditing = (
  bandIndex: number,
  elementIndex: number,
  parentFrameIndex?: number,
) => {
  // Page numbers are generated by the report: only their format, range and
  // style can change, from the property panel
  const band = bands.value[bandIndex];
  const target =
    parentFrameIndex !== undefined
      ? (band?.elements?.[parentFrameIndex] as FrameElement | undefined)
          ?.elements?.[elementIndex]
      : band?.elements?.[elementIndex];
  if (target?.type === "table") {
    selectElement(bandIndex, elementIndex, false, parentFrameIndex);
    openTableConfig({ bandIndex, elementIndex, parentFrameIndex });
    return;
  }
  // A contents list is edited in its properties
  if (target?.type === "contentsList") {
    selectElement(bandIndex, elementIndex, false, parentFrameIndex);
    return;
  }
  if (target?.type === "chart") {
    selectElement(bandIndex, elementIndex, false, parentFrameIndex);
    openChartConfig({ bandIndex, elementIndex, parentFrameIndex });
    return;
  }
  if (isPagination(target)) {
    selectElement(bandIndex, elementIndex, false, parentFrameIndex);
    notification.warning(t("pagination.cannotEdit"));
    return;
  }
  // A Location's map and address come from its place, changed in its properties
  if (isLocationElement(target) || isLocationPart(target)) {
    selectElement(bandIndex, elementIndex, false, parentFrameIndex);
    notification.info(t("location.cannotType"));
    return;
  }
  // A date fills itself in: it is changed in its properties (which can turn it into plain text)
  if (isDateElement(target)) {
    selectElement(bandIndex, elementIndex, false, parentFrameIndex);
    notification.info(t("dateElement.cannotType"));
    return;
  }
  // A linked project detail shows the project's value (its properties can turn it into plain text)
  if (isProjectValue(target)) {
    selectElement(bandIndex, elementIndex, false, parentFrameIndex);
    notification.info(t("projectValue.cannotType"));
    return;
  }
  cleanLegacyAutoDateElement(target);

  editingElement.value = { bandIndex, elementIndex, parentFrameIndex };
  // Select the element
  selectElement(bandIndex, elementIndex, false, parentFrameIndex);
};

// Finish editing
const finishEditing = () => {
  editingElement.value = null;
  updateJRXML();
};

// Cancel editing
const cancelEditing = () => {
  editingElement.value = null;
};

// Initialize an element's Box property: padding only. Borders are pens, written
// by the border presets and Style Settings when the user sets one.
const initBox = (element: DesignElement) => {
  element.box = {
    padding: 0,
    topPadding: 0,
    leftPadding: 0,
    bottomPadding: 0,
    rightPadding: 0,
  };
};

// Download the JRXML file (charts drawn with their numbers, barcodes sized, first)
const downloadJRXML = async () => {
  await Promise.all([ensureChartData(bands.value), ensureBarcodeLibrary(bands.value), ensureMaps(), ensureWatermark()]);
  const content = generateJRXMLContent(
    reportStore.propertiesForJrxml(),
    bands.value,
    reportFields.value,
    reportParameters.value,
    subDatasets.value,
    tableStyles.value,
    reportVariables.value,
    [],
    reportGroups.value,
    totalPages.value,
  );
  jrxmlContent.value = content;

  // Automatically switch to the JRXML tab
  activeTab.value = "jrxml";

  // Create the download link
  const blob = new Blob([content], { type: "application/xml" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${currentFileName.value.trim() || "report"}.jrxml`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  // Save the data
  flushAutoSave();
};

// A side panel opened or closed: the canvas moves to its new place in one
// layout, then glides there from where it was (a transform, so the page isn't
// laid out again on every frame)
const designAreaRef = ref<HTMLElement | null>(null);
const glideCanvas = () => {
  const area = designAreaRef.value;
  if (!area || prefersReducedMotion() || typeof area.animate !== "function") return;
  const anchor = () => (area.querySelector(".page-sheet-wrapper") as HTMLElement | null) ?? area;
  const before = anchor().getBoundingClientRect().left;
  nextTick(() => {
    const dx = before - anchor().getBoundingClientRect().left;
    if (Math.abs(dx) < 1) return;
    area.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], {
      duration: PANEL_MOTION.duration,
      easing: PANEL_MOTION.easing,
    });
  });
};

// Panel visibility control functions
const toggleLeftPanel = () => {
  showLeftPanel.value = !showLeftPanel.value;
};

const toggleRightPanel = () => {
  showRightPanel.value = !showRightPanel.value;
};

const toggleBottomPanel = () => {
  showBottomPanel.value = !showBottomPanel.value;
};

const toggleAIChat = () => {
  showAIChat.value = !showAIChat.value;
};

// AI settings related state
const showAISettings = ref(false);

const toggleAISettings = () => {
  showAISettings.value = !showAISettings.value;
};

// Handle left panel size changes
const handleLeftPanelSizeChange = (newSize: number) => {
  leftPanelWidth.value = newSize;
};

// Properties and methods exposed for testing
defineExpose({
  bands,
  reportProperties,
  createNewFile,
  lastClickedBandIndex,
  handleElementDoubleClick,
  selectElement,
  deleteElement,
  undo,
  redo,
});

// Handle properties panel size changes
const handlePropertyPanelSizeChange = (newSize: number) => {
  propertyPanelWidth.value = newSize;
};

// Handle bottom panel size changes
const handleBottomPanelSizeChange = (newSize: number) => {
  bottomPanelHeight.value = newSize;
};

// Automatically update the JRXML content
// The JRXML is written by the report store (it fits the bands to the page first)
const updateJRXML = () => reportStore.updateJrxml();

// Auto-save each JRXML the store writes, right away
// Every new JRXML: saved on the server once the changes pause
// A JRXML write is the user's when a step was taken since the last one (a
// change recorded for undo, an undo, a redo); otherwise it is the designer's
// own (a new template taking the Default Settings, syncs after opening, a
// library loaded, the project's name read) and is saved quietly
let autoSaveSteps = 0;
// The JRXML before the latest write (to tell what the server has after a
// write the designer made by itself)
let previousJrxml = "";
watch(
  () => reportStore.jrxmlVersion,
  () => {
    const byUser = reportStore.userSteps !== autoSaveSteps;
    autoSaveSteps = reportStore.userSteps;
    // A write the designer made by itself (a data table fitted to its rows
    // once they arrived, the barcode library loaded, a sync) on a template
    // that matched the server still matches it: it is the same content in the
    // designer's words. Without this, a click that records a step but changes
    // nothing (pressing a resize handle) plus such a rewrite made the template
    // count as changed, and leaving or refreshing called the edit API
    const id = currentFileId.value;
    if (!byUser && isServerTemplateId(id) && !isLoadingFile.value) {
      const name = currentFileName.value.trim() || openedTemplateName;
      if (serverSave.serverHasContent({ id, name, jrxml: previousJrxml })) {
        serverSave.markServerHas({ id, name, jrxml: reportStore.jrxmlContent });
      }
    }
    previousJrxml = reportStore.jrxmlContent;
    scheduleAutoSave(false, !byUser);
  },
);

// Location maps: a picture drawn when a Location's place, zoom or map size
// changed; it goes into the same undo step as that change
const drawMaps = () => refreshLocationMaps(() => bands.value, updateJRXML);
watch(() => reportStore.jrxmlVersion, drawMaps);
const ensureMaps = () => ensureLocationMaps(() => bands.value, updateJRXML);
// The watermark's printed picture: drawn again when its setup or the page size
// changed, in the same undo step as that change
watch(() => reportStore.jrxmlVersion, () => refreshWatermarks(() => bands.value, updateJRXML));
const ensureWatermark = () => ensureWatermarks(() => bands.value, updateJRXML);
// The user's saved table styles read again when their settings arrive from
// the server (changed on another device or in Default Settings): the open
// template's tables follow them (a style gone: its tables keep their colours)
watch(() => userSettings.fromServer, () => reportStore.refreshTableStyles());

// Copy an element to the clipboard (and to this tab's sessionStorage, so
// Ctrl+V still works where the browser won't let the page read the clipboard)
const copyElement = async () => {
  if (!selectedElement.value) return;
  const { bandIndex, elementIndex, parentFrameIndex } = selectedElement.value;
  const band = bands.value[bandIndex];
  const box =
    parentFrameIndex !== undefined ? (band?.elements?.[parentFrameIndex] as FrameElement | undefined) : undefined;
  const source = box ? box.elements?.[elementIndex] : band?.elements?.[elementIndex];
  if (!band || !source) return;
  const elementData = JSON.parse(JSON.stringify(source));
  // An item copied out of a box is pasted on the page: its place in the band
  if (box) {
    elementData.x = (elementData.x || 0) + box.x;
    elementData.y = (elementData.y || 0) + box.y;
    if (box.pageIndex !== undefined) elementData.pageIndex = box.pageIndex;
  }
  // Keep only borders with a width greater than 0
  if (elementData.box) {
    if (elementData.box.pen && elementData.box.pen.lineWidth <= 0) delete elementData.box.pen;
    ["topPen", "leftPen", "bottomPen", "rightPen"].forEach((penType) => {
      if (elementData.box[penType] && elementData.box[penType].lineWidth <= 0) delete elementData.box[penType];
    });
    if (Object.keys(elementData.box).length === 0) delete elementData.box;
  }
  const clipboardData = JSON.stringify({
    type: "PDF_DESIGNER_ELEMENT",
    version: "1.0",
    elementData,
    // Ctrl+V pastes back into the section it was copied from
    sourceBandType: band.type,
  });
  sessionStorage.setItem("pdfDesignerCopiedElement", clipboardData);
  try {
    await navigator.clipboard.writeText(clipboardData);
  } catch (err) {
    console.error("Failed to copy to clipboard:", err);
  }
};

// Paste an element from the clipboard. With a screen point (right-click → Paste)
// it lands there; otherwise (Ctrl+V, toolbar) next to the original.
const pasteElement = async (at?: { clientX: number; clientY: number }) => {
  const isOurs = (data: any) =>
    data?.type === "PDF_DESIGNER_ELEMENT" && data.elementData;
  try {
    // First try reading from the clipboard
    const clipboardData = JSON.parse(await navigator.clipboard.readText());
    if (isOurs(clipboardData)) processPastedElement(clipboardData, at);
  } catch (err) {
    console.error("Failed to read from clipboard:", err);
    // Fallback: try reading from sessionStorage
    try {
      const savedData = sessionStorage.getItem("pdfDesignerCopiedElement");
      const clipboardData = savedData ? JSON.parse(savedData) : null;
      if (isOurs(clipboardData)) processPastedElement(clipboardData, at);
    } catch (sessionErr) {
      console.error("Failed to read from sessionStorage:", sessionErr);
    }
  }
};

// Screen rectangles of a band on the canvas: one per page sheet it shows on
// (a Detail band only on its own page)
const getBandScreenRects = (bandIndex: number, pageIndex?: number): DOMRect[] => {
  const sheetSelector =
    pageIndex === undefined ? ".page-sheet" : `.page-sheet[data-page-index="${pageIndex}"]`;
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      `${sheetSelector} .band[data-band-index="${bandIndex}"]`,
    ),
  ).map((el) => el.getBoundingClientRect());
};

// The part of the canvas the user can see right now
const getCanvasViewportRect = (): DOMRect | null =>
  document.querySelector<HTMLElement>(".paper-container")?.getBoundingClientRect() ?? null;

// Whether the middle of an element at (x, y) in a band is on screen
const isBandSpotOnScreen = (
  bandIndex: number,
  pageIndex: number | undefined,
  element: { x: number; y: number; width: number; height: number },
): boolean => {
  const view = getCanvasViewportRect();
  if (!view) return true;
  const zoom = zoomLevel.value;
  return getBandScreenRects(bandIndex, pageIndex).some((rect) => {
    const cx = rect.left + (element.x + element.width / 2) * zoom;
    const cy = rect.top + (element.y + element.height / 2) * zoom;
    return cx >= view.left && cx <= view.right && cy >= view.top && cy <= view.bottom;
  });
};

// The middle of the visible part of the Detail section: the page showing the
// most of it, in that band's coordinates
const getVisibleDetailCentre = (
  detailIndex: number,
): { pageIndex: number; x: number; y: number } | null => {
  const view = getCanvasViewportRect();
  if (!view) return null;
  let best: { pageIndex: number; x: number; y: number; area: number } | null = null;
  document.querySelectorAll<HTMLElement>(".page-sheet").forEach((sheet) => {
    const bandEl = sheet.querySelector<HTMLElement>(
      `.band[data-band-index="${detailIndex}"]`,
    );
    if (!bandEl || sheet.dataset.pageIndex === undefined) return;
    const rect = bandEl.getBoundingClientRect();
    const left = Math.max(rect.left, view.left);
    const right = Math.min(rect.right, view.right);
    const top = Math.max(rect.top, view.top);
    const bottom = Math.min(rect.bottom, view.bottom);
    const area = Math.max(0, right - left) * Math.max(0, bottom - top);
    if (area > 0 && (!best || area > best.area)) {
      best = {
        pageIndex: parseInt(sheet.dataset.pageIndex, 10),
        x: ((left + right) / 2 - rect.left) / zoomLevel.value,
        y: ((top + bottom) / 2 - rect.top) / zoomLevel.value,
        area,
      };
    }
  });
  return best;
};

// Keep an element inside the printable width (and below the band's top)
const fitInPrintableWidth = (element: DesignElement) => {
  const maxX = Math.max(0, printableWidth.value - (element.width || 0));
  element.x = Math.min(Math.max(0, element.x), Math.round(maxX));
  element.y = Math.max(0, element.y);
};

// Step a pasted element down and right past copies already at its spot, so
// repeated pastes fan out instead of stacking exactly on top of each other
const stepPastCopies = (element: DesignElement, bandIndex: number, pageIndex: number) => {
  const band = bands.value[bandIndex];
  if (!band) return;
  const isDetail = band.type === BAND_TYPE_CONSTANTS.DETAIL;
  const offset = KEYBOARD_CONSTANTS.ELEMENT_PASTE_OFFSET;
  const isTaken = () =>
    band.elements.some(
      (el) =>
        (!isDetail || (el.pageIndex ?? 0) === pageIndex) &&
        Math.abs(el.x - element.x) < 1 &&
        Math.abs(el.y - element.y) < 1,
    );
  for (let i = 0; i < 100 && isTaken(); i++) {
    const before = { x: element.x, y: element.y };
    element.x += offset;
    element.y += offset;
    fitInPrintableWidth(element);
    if (element.x === before.x && element.y === before.y) break;
  }
};

// Handle the pasted clipboard data (extracted into a separate function for reuse)
const processPastedElement = (
  clipboardData: { elementData: any; sourceBandType?: string },
  at?: { clientX: number; clientY: number },
) => {
  const detailIndex = bands.value.findIndex(
    (b) => b.type === BAND_TYPE_CONSTANTS.DETAIL,
  );

  // Create the new element (deep clone)
  const newElement = JSON.parse(JSON.stringify(clipboardData.elementData));
  // A copy is a separate element: new IDs for it and everything inside it
  refreshUuids(newElement);
  // A pasted Table of Contents is a list of its own, never part of the one it
  // was copied from (a copied second column would share its rows)
  if (newElement.type === "contentsList") delete newElement.list?.continues;
  if (newElement.id) {
    newElement.id = `element_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  // Ensure the element's position and size are integers
  newElement.x = Math.round(newElement.x || 0);
  newElement.y = Math.round(newElement.y || 0);
  if (newElement.width) newElement.width = Math.round(newElement.width);
  if (newElement.height) newElement.height = Math.round(newElement.height);

  // A page border or watermark goes back to the Background band, where only
  // one of each is allowed
  if (clipboardData.sourceBandType === BAND_TYPE_CONSTANTS.BACKGROUND) {
    const watermark = isWatermark(newElement);
    if (watermark ? rejectSecondWatermark() : rejectSecondPageBorder()) return;
    saveStateToHistory();
    const backgroundIndex = ensureBackgroundBand();
    const background = bands.value[backgroundIndex]!;
    // The watermark first: it prints behind the page border
    if (watermark) background.elements.unshift(newElement);
    else background.elements.push(newElement);
    selectElement(backgroundIndex, watermark ? 0 : background.elements.length - 1);
    updateJRXML();
    return;
  }

  // Right-click → Paste on a page: the element's top-left corner at the
  // clicked point. A click in the grey area around the pages pastes like Ctrl+V.
  let target: { bandIndex: number; pageIndex: number } | null = null;
  if (at) {
    const { bandUnderMouse, sheetUnderMouse } = getTargetBandAndSheetUnderPoint(
      at.clientX,
      at.clientY,
    );
    const sheetRect = sheetUnderMouse?.getBoundingClientRect();
    const onPage =
      !!sheetRect &&
      at.clientX >= sheetRect.left &&
      at.clientX < sheetRect.right &&
      at.clientY >= sheetRect.top &&
      at.clientY < sheetRect.bottom;
    if (onPage && bandUnderMouse?.dataset.bandIndex !== undefined) {
      const bandRect = bandUnderMouse.getBoundingClientRect();
      target = {
        bandIndex: parseInt(bandUnderMouse.dataset.bandIndex, 10),
        pageIndex: parseInt(sheetUnderMouse?.dataset.pageIndex ?? "0", 10),
      };
      newElement.x = Math.round((at.clientX - bandRect.left) / zoomLevel.value);
      newElement.y = Math.round((at.clientY - bandRect.top) / zoomLevel.value);
      fitInPrintableWidth(newElement);
    }
  }

  if (!target) {
    // Ctrl+V / toolbar: back into the section it was copied from, next to the
    // original. Tables only live in Detail; an unknown section (an older copy,
    // or one from another report) means Detail as well.
    let bandIndex =
      newElement.type === "table"
        ? detailIndex
        : bands.value.findIndex(
            (b) =>
              b.type === clipboardData.sourceBandType &&
              b.type !== BAND_TYPE_CONSTANTS.BACKGROUND,
          );
    if (bandIndex === -1) bandIndex = detailIndex;
    target = {
      bandIndex,
      pageIndex: Math.min(newElement.pageIndex ?? 0, Math.max(0, totalPages.value - 1)),
    };
    fitInPrintableWidth(newElement);
    stepPastCopies(newElement, target.bandIndex, target.pageIndex);

    // Out of sight (scrolled away, or on another page): the middle of the
    // visible part of Detail instead, so the user sees what was pasted
    const isDetail = bands.value[bandIndex]?.type === BAND_TYPE_CONSTANTS.DETAIL;
    if (
      detailIndex !== -1 &&
      !isBandSpotOnScreen(bandIndex, isDetail ? target.pageIndex : undefined, newElement)
    ) {
      const centre = getVisibleDetailCentre(detailIndex);
      if (centre) {
        target = { bandIndex: detailIndex, pageIndex: centre.pageIndex };
        newElement.x = Math.round(centre.x - (newElement.width || 0) / 2);
        newElement.y = Math.round(centre.y - (newElement.height || 0) / 2);
        fitInPrintableWidth(newElement);
        stepPastCopies(newElement, target.bandIndex, target.pageIndex);
      }
    }
  }

  const targetBandIndex = target.bandIndex;
  const targetBand = bands.value[targetBandIndex];
  if (!targetBand) {
    console.error("Target band does not exist");
    return;
  }
  // Tables only live in the Detail section
  if (newElement.type === "table" && targetBand.type !== BAND_TYPE_CONSTANTS.DETAIL) {
    notification.warning(t("dataTable.onlyInDetail"));
    return;
  }
  // Detail elements belong to a page; other sections repeat on every page
  if (targetBand.type === BAND_TYPE_CONSTANTS.DETAIL) {
    newElement.pageIndex = target.pageIndex;
    const problem = pageProblem(newElement, target.pageIndex);
    if (problem) {
      warnSpecialPageProblem(problem);
      return;
    }
  } else {
    const problem = secondContentsProblem(newElement);
    if (problem) {
      warnSpecialPageProblem(problem);
      return;
    }
    delete newElement.pageIndex;
  }

  // It must fit in the band, growing it up to its maximum if needed; too tall
  // is refused before anything changes
  const bandPlan = planDropInBand(targetBandIndex, newElement);
  if (bandPlan.kind === "tooTall") {
    warnTooTallForBand(targetBandIndex, newElement.height, bandPlan.maxHeight);
    return;
  }
  saveStateToHistory();
  applyDropInBand(targetBandIndex, newElement, bandPlan);

  // Add it to the target band
  if (!targetBand.elements) {
    targetBand.elements = [];
  }

  targetBand.elements.push(newElement);
  // A pasted table gets its own dataset and name
  ensureUniqueTableDatasets(bands.value);

  // Select the newly added element
  const newElementIndex = targetBand.elements.length - 1;
  selectElement(targetBandIndex, newElementIndex);

  // Update JRXML
  updateJRXML();
};

// The File menu, for the Open shortcut
const fileManagerRef = ref<InstanceType<typeof FileManager> | null>(null);

// A click on the page takes the keyboard back from a field outside it (a
// settings field, the search box): until now the field kept the focus and any
// text selected in it, so Ctrl+C / Ctrl+V / Delete went to the field and the
// selected element was not copied, pasted or deleted. A click inside a text
// being typed in, or on a field on the page, keeps it.
// Where the mouse last was in the window (Ctrl+V pastes there); none once it
// leaves the window
let lastPointer: { clientX: number; clientY: number } | null = null;
const notePointer = (event: PointerEvent) => {
  lastPointer = { clientX: event.clientX, clientY: event.clientY };
};
const forgetPointer = (event: MouseEvent) => {
  if (!event.relatedTarget) lastPointer = null;
};

const takeKeyboardForPage = (event: PointerEvent) => {
  const target = event.target as HTMLElement | null;
  if (!target?.closest?.(".designer-canvas")) return;
  if (target.closest("input, textarea, select, [contenteditable='true']")) return;
  const active = document.activeElement as HTMLElement | null;
  const typing = (el: Element | null) =>
    !!el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || (el as HTMLElement).isContentEditable);
  if (active && typing(active) && !active.closest(".designer-canvas")) active.blur();
  // Text selected outside a field on the page (a word in a panel) is let go
  const selection = window.getSelection();
  const anchor = selection?.anchorNode;
  const anchorEl = anchor instanceof Element ? anchor : anchor?.parentElement ?? null;
  if (selection && !selection.isCollapsed && !anchorEl?.closest("[contenteditable='true'], input, textarea")) {
    selection.removeAllRanges();
  }
};

// Define the handleKeyDown function at the top level of the component
const handleKeyDown = (event: KeyboardEvent) => {
  // Get the currently active element, used to determine focus state
  const activeEl = document.activeElement;
  const isInputFocused =
    activeEl &&
    (activeEl.tagName === "INPUT" ||
      activeEl.tagName === "TEXTAREA" ||
      activeEl.tagName === "SELECT");
  const isTextareaFocused = activeEl && activeEl.tagName === "TEXTAREA";

  // Detect whether any text is selected
  const selection = window.getSelection();
  const isTextSelected = selection && selection.toString().trim().length > 0;

  // Detect whether the Ctrl key (Windows) or Meta key (Mac) is pressed
  const isCtrlOrMetaPressed = event.ctrlKey || event.metaKey;
  // The letter pressed, the same with Caps Lock or Shift on ("C" → "c"), and
  // on a keyboard whose letters aren't Latin (the key's place: KeyC → "c")
  const letter = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : event.key.toLowerCase();

  // CTRL/CMD+0 resets the zoom level
  if (isCtrlOrMetaPressed && event.key === "0") {
    event.preventDefault();
    resetZoom();
    return;
  }

  // CTRL/CMD+Plus/Equal zooms in
  if (isCtrlOrMetaPressed && (event.key === "=" || event.key === "+")) {
    event.preventDefault();
    zoomIn();
    return;
  }

  // CTRL/CMD+Minus zooms out
  if (isCtrlOrMetaPressed && (event.key === "-" || event.key === "_")) {
    event.preventDefault();
    zoomOut();
    return;
  }

  // Alt+N starts a new template (the browser keeps Ctrl+N for a new window)
  // Not while typing: on a Mac, Option+N types accents (ñ)
  const isTyping = isInputFocused || (activeEl as HTMLElement | null)?.isContentEditable;
  // (every user; not while a template is being opened or made)
  if (event.altKey && !event.shiftKey && !isCtrlOrMetaPressed && event.code === "KeyN" && !isTyping) {
    if (templateBusy.value) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    createNewFile();
    return;
  }

  // CTRL/CMD+O opens the Open window (My templates / From my computer)
  // (developers only, with the File menu)
  if (SHOW_DEVELOPER_TOOLS && isCtrlOrMetaPressed && !event.altKey && event.key.toLowerCase() === "o") {
    event.preventDefault();
    fileManagerRef.value?.showOpenWindow();
    return;
  }

  // A default template can only be looked at: no other shortcut acts on it
  if (readOnlyTemplate.value) return;

  // CTRL/CMD+S saves the template on the report server now
  if (isCtrlOrMetaPressed && letter === "s") {
    event.preventDefault();
    void saveNow();
    return;
  }

  // CTRL/CMD+B toggles the bottom panel (developers only)
  if (SHOW_DEVELOPER_TOOLS && isCtrlOrMetaPressed && letter === "b" && !isTyping) {
    event.preventDefault();
    toggleBottomPanel();
    return;
  }

  // CTRL/CMD+Z undoes an action. While typing in a box (AI chat, a panel
  // field, a popup's search) the browser undoes the typing instead
  const isTypingText =
    activeEl?.tagName === "TEXTAREA" ||
    (activeEl as HTMLElement | null)?.isContentEditable ||
    (activeEl instanceof HTMLInputElement && ["text", "search", "email", "url", "tel", "password"].includes(activeEl.type));
  // With nothing left the keys say so (the header's button is greyed out)
  if (isCtrlOrMetaPressed && letter === "z" && !event.shiftKey && !isTypingText) {
    event.preventDefault();
    if (!undo() && !viewingDefaultTemplate.value) notification.info(t("editor.noMoreUndo"));
    return;
  }

  // CTRL/CMD+Y (or CTRL/CMD+Shift+Z) redoes an action
  if (isCtrlOrMetaPressed && (letter === "y" || (letter === "z" && event.shiftKey)) && !isTypingText) {
    event.preventDefault();
    if (!redo() && !viewingDefaultTemplate.value) notification.info(t("editor.noMoreRedo"));
    return;
  }

  // CTRL/CMD+C handling: first check whether an input is focused, and if so, fall back to the browser's default copy behavior
  if (isCtrlOrMetaPressed && letter === "c" && !event.shiftKey && !event.altKey) {
    // If an input is focused (or a text on the page is being typed in), use the browser's default copy behavior
    if (isInputFocused || isTyping) {
      // Don't prevent the default behavior; let the browser perform its default text copy
      return;
    }

    // If text is selected, use the browser's default copy behavior
    if (isTextSelected) {
      // Don't prevent the default behavior; let the browser perform its default text copy
      return;
    }

    // If no text is selected but an element is selected, copy the element
    if (selectedElement.value) {
      event.preventDefault();
      copyElement();
      return;
    }

    // If neither text nor an element is selected, but the design area has focus, copy the JRXML
    if (isDesignAreaFocused.value) {
      event.preventDefault();
      copyJRXML();
      return;
    }
  }

  // CTRL/CMD+V handling: first check whether an input is focused, and if so, fall back to the browser's default paste behavior
  if (isCtrlOrMetaPressed && letter === "v" && !event.shiftKey && !event.altKey) {
    // If an input is focused, use the browser's default paste behavior
    if (isInputFocused) {
      // Don't prevent the default behavior; let the browser perform its default text paste
      return;
    }

    // Paste an element (not while typing in a text or table cell on the page)
    if (isDesignAreaFocused.value && !isTextareaFocused && !isTyping) {
      event.preventDefault();
      // Where the mouse is: on a page, the copy's top-left corner goes there
      // (off the pages, next to the original, as before)
      pasteElement(lastPointer ?? undefined);
      return;
    }
  }

  // Delete key removes the selected component (only outside edit mode and when no input is focused)
  if (
    (event.key === "Delete" || event.key === "Backspace") &&
    (selectedElement.value ||
      (selectedElements.value && selectedElements.value.length > 0)) &&
    !editingElement.value &&
    !isInputFocused &&
    !isTyping
  ) {
    event.preventDefault();
    deleteElement();
    return;
  }

  // Arrow key handling: Shift+Arrow nudges the element's position, Arrow alone selects a neighboring component
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    // If an input is focused (or a text is typed in), use the default behavior (move the cursor)
    if (isInputFocused || isTyping) {
      return;
    }

    event.preventDefault();

    // If Shift is held and an element is selected, nudge its position
    if (event.shiftKey && selectedElement.value) {
      moveElementByKeyboard(event.key, event.repeat);
    } else {
      // Otherwise, perform the original navigation behavior
      navigateElements(event.key);
    }
    return;
  }
};

// Keyboard navigation to select a neighboring component
const navigateElements = (direction: string) => {
  if (!selectedElement.value) return;

  const { bandIndex: currentBandIndex, elementIndex: currentElementIndex } =
    selectedElement.value;
  const currentBand = bands.value[currentBandIndex];
  const currentElement = currentBand?.elements[currentElementIndex];

  if (!currentBand || !currentElement) return;

  let nearestElement: {
    bandIndex: number;
    elementIndex: number;
    distance: number;
  } | null = null;
  let currentBandY = 0;

  // Calculate the current element's absolute position
  const currentX = currentElement.x;
  const currentY = currentBandY + currentElement.y;

  // Iterate over all elements to find the nearest one matching the direction criteria
  bands.value.forEach((band, bandIdx) => {
    // Accumulate the band's Y offset
    const bandOffsetY = currentBandY;
    currentBandY += band.height;

    band.elements.forEach((element, elementIdx) => {
      // Skip the currently selected element
      if (bandIdx === currentBandIndex && elementIdx === currentElementIndex)
        return;

      // Calculate the element's absolute position
      const elementX = element.x;
      const elementY = bandOffsetY + element.y;

      // Determine whether it matches the direction criteria
      let isValidDirection = false;

      switch (direction) {
        case "ArrowUp":
          isValidDirection = elementY < currentY;
          break;
        case "ArrowDown":
          isValidDirection = elementY > currentY;
          break;
        case "ArrowLeft":
          isValidDirection = elementX < currentX;
          break;
        case "ArrowRight":
          isValidDirection = elementX > currentX;
          break;
      }

      if (isValidDirection) {
        // Calculate the distance
        let distance = 0;
        switch (direction) {
          case "ArrowUp":
          case "ArrowDown":
            distance =
              Math.abs(elementY - currentY) +
              Math.abs(elementX - currentX) *
                KEYBOARD_CONSTANTS.SECONDARY_AXIS_WEIGHT; // Y axis is primary, X axis is secondary
            break;
          case "ArrowLeft":
          case "ArrowRight":
            distance =
              Math.abs(elementX - currentX) +
              Math.abs(elementY - currentY) *
                KEYBOARD_CONSTANTS.SECONDARY_AXIS_WEIGHT; // X axis is primary, Y axis is secondary
            break;
        }

        // Update the nearest element
        if (!nearestElement || distance < nearestElement.distance) {
          nearestElement = {
            bandIndex: bandIdx,
            elementIndex: elementIdx,
            distance,
          };
        }
      }
    });
  });

  // Select the nearest element
  if (nearestElement) {
    // Use a type assertion to ensure valid property access
    const element = nearestElement as {
      bandIndex: number;
      elementIndex: number;
    };
    selectElement(element.bandIndex, element.elementIndex);
  }
};

// Nudge an element's position using the keyboard: to the next grid line with
// Snap to Grid on, else 1px. Holding the key down is one undo step.
const moveElementByKeyboard = (direction: string, repeat = false) => {
  if (!selectedElement.value) return;

  const { bandIndex: currentBandIndex } = selectedElement.value;
  let { elementIndex: currentElementIndex, parentFrameIndex } = selectedElement.value;
  const currentBand = bands.value[currentBandIndex];
  // A Location's map or address: the whole Location moves (its layout places them)
  if (parentFrameIndex !== undefined && isLocationElement(currentBand?.elements[parentFrameIndex])) {
    currentElementIndex = parentFrameIndex;
    parentFrameIndex = undefined;
  }
  // An item in a box is found inside the box, and moves only within it
  const parentBox =
    parentFrameIndex !== undefined
      ? (currentBand?.elements[parentFrameIndex] as FrameElement | undefined)
      : undefined;
  const currentElement =
    parentFrameIndex !== undefined
      ? parentBox?.elements?.[currentElementIndex]
      : currentBand?.elements[currentElementIndex];

  if (!currentBand || !currentElement) return;
  // The watermark covers the printable area; its place is set in its panel
  if (isWatermark(currentElement)) return;

  // The grid is drawn per band, so an item in a box steps to band grid lines
  const grid = enableSnapToGrid.value ? gridStepFor(currentBandIndex, currentElement.pageIndex) : null;
  const offsetX = parentBox?.x ?? 0;
  const offsetY = parentBox?.y ?? 0;
  const step = (value: number, dir: 1 | -1, offset: number, axis: "x" | "y") =>
    grid ? nextGridLine(value, grid[axis], dir, offset) : value + dir;

  // Calculate the new position
  let newX = currentElement.x;
  let newY = currentElement.y;

  switch (direction) {
    case "ArrowUp":
      newY = Math.max(0, step(currentElement.y, -1, offsetY, "y"));
      break;
    case "ArrowDown": {
      const next = step(currentElement.y, 1, offsetY, "y");
      // Elements in a band stay within it (box parts are kept in their box below)
      const maxDown = parentBox
        ? Infinity
        : bandAreaHeight(currentBandIndex, currentElement.pageIndex) - currentElement.height;
      newY = maxDown > 0 ? Math.min(maxDown, next) : next;
      break;
    }
    case "ArrowLeft":
      newX = Math.max(0, step(currentElement.x, -1, offsetX, "x"));
      break;
    case "ArrowRight": {
      const next = step(currentElement.x, 1, offsetX, "x");
      newX = parentBox
        ? next
        : Math.min(Math.max(0, printableWidth.value - currentElement.width), next);
      break;
    }
  }

  if (parentBox && isBoxPart(currentElement)) {
    ({ x: newX, y: newY } = clampPositionInBox(
      { ...currentElement, x: newX, y: newY },
      parentBox,
    ));
  }

  if (newX === currentElement.x && newY === currentElement.y) return;

  // Save the pre-move state to history (for undo), once per key press
  if (!repeat) saveStateToHistory();

  // Update the element's position
  currentElement.x = newX;
  currentElement.y = newY;

  // Trigger an update
  updateJRXML();

  // Check whether it's now out of bounds
  updateOutOfBoundsElements();
};

// The address names the open template (/designer/<id>), so a reload or a link
// opens it again; going back / forward to another template's address opens it
const route = useRoute();
const router = useRouter();
// One address shape: /designer/<server id> for every template on the report
// server (default or the tenant's own), /designer for one not there yet (a
// fresh template before its create, a .jrxml opened from the computer). A
// browser-only id is never shown. A default template being looked at shows its
// own id; a new template being made on the server keeps the address until its
// id arrives
watch(
  [currentFileId, creatingTemplate, openedDefaultTemplate, openingDefaultTemplate],
  ([id]) => {
    if (creatingTemplate.value || openingDefaultTemplate.value) return;
    const viewed = viewingDefaultTemplate.value ? openedDefaultTemplate.value?.sourceId : undefined;
    const wanted = viewed ?? (isServerTemplateId(id) ? id : "");
    const shown = typeof route.params.id === "string" ? route.params.id : "";
    if (wanted && shown !== wanted) router.replace({ name: "designer", params: { id: wanted } });
    else if (!wanted && (shown || Object.keys(route.query).length)) router.replace({ name: "designer" });
  },
  { deep: true },
);

// Whether the designer's parser reads this JRXML without failing
function canParseJrxml(text: string): boolean {
  try {
    parseJRXMLContent(text);
    return true;
  } catch (error) {
    console.error("The server template's JRXML can't be read:", error);
    return false;
  }
}

// A template just made (Create template, File → New) takes the user's
// Default Settings as they are now (read again from the server first,
// refreshFromServer): paper, margins, font, page sections, section heights and
// their limits. Whatever the server's create put in it is kept; its content
// is refitted to the page. No undo step (the template has just opened)
function giveTemplateUserDefaults(): void {
  const defaults = loadReportDefaults();
  const page = reportProperties.value;
  const before = pageGeometryOf(page);
  page.pageWidth = defaults.pageWidth;
  page.pageHeight = defaults.pageHeight;
  page.orientation = defaults.pageWidth > defaults.pageHeight ? "landscape" : "portrait";
  page.leftMargin = defaults.leftMargin;
  page.rightMargin = defaults.rightMargin;
  page.topMargin = defaults.topMargin;
  page.bottomMargin = defaults.bottomMargin;
  page.defaultFont = { ...defaults.font };
  page.bandLimits = getEffectiveDefaultBandLimits();
  reportStore.setBandTypes(defaults.bandTypes, { record: false });
  const config = getEffectiveDefaultBandConfig();
  for (const band of bands.value) {
    if (band.type === BAND_TYPE_CONSTANTS.DETAIL || band.type === BAND_TYPE_CONSTANTS.BACKGROUND) continue;
    const height = config[band.type]?.defaultHeight;
    if (typeof height === "number") band.height = height;
  }
  // Detail takes the rest of the page; the content follows it (JRXML written)
  handlePageSetupChange(before);
}

// The JRXML of an empty template with the user's default settings
function emptyTemplateJrxml(): string {
  reportStore.loadReport({});
  reportStore.updateJrxml();
  return reportStore.jrxmlContent;
}

// Duplicate (asked first): the server copies a template (POST /v2/reports/copy)
// and the copy shows up in Templates. From the default template's bar, the ⌄
// by the template's name (the open template) or a row of File → Open
const copyTemplate = useCopyTemplate();
// What the question is about: its server id, name, and whether it is the
// template open here (its latest changes are saved first)
const copyTarget = ref<{ id: string; name: string; current: boolean } | null>(null);
// The copy just made: asked whether to open it (OpenCopy popup)
const madeCopy = ref<{ id: string; name: string } | null>(null);
const openCopyDialog = ref(false);
function askDuplicate(target: { id: string; name: string; current: boolean }): void {
  copyTarget.value = target;
  copyDialogOpen.value = true;
}
// The open template: a default being looked at (its server id), else the tenant's own
function askDuplicateOpenTemplate(): void {
  const opened = viewingDefaultTemplate.value ? openedDefaultTemplate.value : null;
  const id = opened?.sourceId ?? currentFileId.value;
  if (!isServerTemplateId(id)) return;
  askDuplicate({ id, name: opened?.name ?? (currentFileName.value.trim() || openedTemplateName), current: true });
}
// File → Make a copy: the open server template (a default or the user's
// own), once it is open
const canCopyTemplate = computed(
  () =>
    !templateBusy.value &&
    (viewingDefaultTemplate.value ? isServerTemplateId(openedDefaultTemplate.value?.sourceId) : isServerTemplateId(currentFileId.value)),
);
const showFileMenu = computed(() => SHOW_DEVELOPER_TOOLS || canCopyTemplate.value);
// A template picked in File → Open (it may be the one open here)
function askDuplicateFromList(template: { id: string; name: string }): void {
  askDuplicate({ ...template, current: template.id === currentFileId.value });
}
async function duplicateTemplate(): Promise<void> {
  const target = copyTarget.value;
  if (!target) return;
  // The open template's latest changes reach the server first, so the copy has them
  if (target.current && !readOnlyTemplate.value) {
    await finishTyping();
    const saved = await serverSave.flush(true);
    if (!saved) {
      notification.error(t("reportCatalog.copy.notSaved"));
      return;
    }
  }
  copyTemplate.mutate(target.id, {
    onSuccess: async (answer) => {
      const id = answer?.id ?? (await fetchNewestCopyId(target.name).catch(() => null));
      if (!id) {
        notification.success(t("reportCatalog.copy.done", { name: target.name }));
        return;
      }
      madeCopy.value = { id, name: answer?.report?.name || target.name };
      openCopyDialog.value = true;
    },
    onError: async (error) =>
      notification.error(
        t("reportCatalog.copy.failed", {
          reason: await reportServerErrorText(error, t("reportCatalog.defaultTemplates.errors.unknown")),
        }),
      ),
  });
}

// Opens a server template (default or the tenant's own) from the report
// server, always (GET …/rptadn_TenantReport/{id}?fetchPlan=…): its content's
// JRXML, else an empty layout with a warning. A default stays read only; one of
// the tenant's own keeps the server's id. Fails with a message, leaving the
// template that was open
// A template's working copy put back when it opens: changes the server never
// confirmed come back and are saved again (they win over the server's
// content); a copy the server has comes back only for its undo steps, when
// the server still holds exactly that content (else the server's newer
// content wins and the copy goes)
function restoreWorkingCopy(copy: TemplateWorkingCopy, serverJrxml: string): void {
  const sameOnServer = serverJrxml.trim() === copy.jrxml.trim() || reportStore.jrxmlContent === copy.jrxml;
  // Marked as not saved, but the server holds exactly it (the save went
  // through before it could be marked): nothing to send again
  if (!copy.serverHas && sameOnServer) copy = { ...copy, serverHas: true };
  if (copy.serverHas && !sameOnServer) {
    clearWorkingCopy();
    return;
  }
  reportStore.restoreWorkingState(copy.state);
  if (!copy.serverHas) {
    currentFileName.value = copy.name;
    saveAnywayId = copy.templateId;
    notification.info(t("workingCopy.restored"));
  } else {
    // The server has it: only the steps came back (nothing to send)
    openedTemplateName = copy.name;
  }
}

let openingTemplateId = "";
async function openDefaultTemplate(id: string): Promise<void> {
  // Asked twice for the same template (mount and address): opened once
  if (openingDefaultTemplate.value && openingTemplateId === id) return;
  openingTemplateId = id;
  openingDefaultTemplate.value = true;
  try {
    // A template just made here takes the user's newest Default Settings
    const madeHere = newServerTemplateIds.has(id);
    const [template] = await Promise.all([
      fetchDefaultTemplate(id),
      madeHere ? userSettings.refreshFromServer() : Promise.resolve(),
    ]);
    // The user went elsewhere meanwhile
    if (route.params.id !== id) return;
    // Opened only once the designer's own start is done
    if (isLoadingFile.value) {
      await new Promise<void>((resolve) => {
        const stop = watch(isLoadingFile, (loading) => {
          if (loading) return;
          stop();
          resolve();
        });
      });
    }
    // The template that was open keeps its last changes first
    flushAutoSave();
    // A .jrxml from the computer just made into this template opens with
    // its JRXML (held in memory until now) instead of the create's content
    const uploaded = !template.isDefault && uploadedJrxml?.id === id ? uploadedJrxml.jrxml : null;
    uploadedJrxml = null;
    openedTemplateName = template.name;
    savedTemplateId = "";
    saveAnywayId = "";
    templateReportId = template.reportId ?? "";
    templateReportParameters = template.reportParameters ?? [];
    openedWithoutJrxml = false;
    serverSave.startTemplate();
    // The browser keeps one template's working copy: another template's goes
    const workingCopy = readWorkingCopy();
    if (workingCopy && (workingCopy.templateId !== id || template.isDefault)) clearWorkingCopy();
    if (uploaded) {
      applyJrxml(uploaded, template.name, "server", id);
      // Saved on the server at once (below), so the server holds the JRXML
      newServerTemplateIds.delete(id);
      saveAnywayId = id;
    } else {
      // Content that isn't a JRXML the designer can open (none, an HTML
      // template, a damaged JRXML): an empty layout, with a warning saying why
      const problem = template.problem ?? (canParseJrxml(template.jrxml) ? undefined : TemplateContentProblem.badJrxml);
      openedWithoutJrxml = !!problem;
      // A template just made here holds the create's own template, not a JRXML
      const isNew = madeHere && problem !== TemplateContentProblem.badJrxml;
      // This template's newer version waits in the browser's working copy (the
      // server never got it): it is put back below, so the server's content (or
      // its absence) isn't announced; one message says what happened
      const restoring = !madeHere && !template.isDefault && workingCopy?.templateId === id && !workingCopy.serverHas;
      const warning = restoring
        ? null
        : problem && !isNew
          ? { type: "warning" as const, text: t(`reportCatalog.defaultTemplates.contentProblems.${problem}`, { name: template.name }) }
          : undefined;
      applyJrxml(
        problem ? emptyTemplateJrxml() : template.jrxml,
        template.name,
        template.isDefault ? "default" : "server",
        id,
        warning,
      );
      // Its Template Settings = the user's Default Settings now (only once:
      // opened again, it keeps what it was saved with)
      if (madeHere && !template.isDefault) {
        newServerTemplateIds.delete(id);
        giveTemplateUserDefaults();
        saveAnywayId = id;
      }
    }
    // This template's working copy in the browser: its changes and undo steps
    // come back (changes the server never got are sent again)
    if (!uploaded && !madeHere && !template.isDefault && workingCopy?.templateId === id) {
      restoreWorkingCopy(workingCopy, template.jrxml);
    }
    // From here on, only the user's own steps count as changes, and the
    // template as it opened is what the server has (a sync after opening that
    // writes the same JRXML sends nothing)
    openedAtStep = reportStore.userSteps;
    if (saveAnywayId !== id) {
      // The name as the header shows it (trimmed, or "Untitled Template" for
      // none) is the opened one: a stray space in the server's name is no rename
      openedTemplateName = currentFileName.value;
      const name = currentFileName.value.trim() || openedTemplateName;
      serverSave.markServerHas({ id, name, jrxml: reportStore.jrxmlContent }, { id, name, jrxml: template.jrxml });
    }
    // Saved on the server at once, so the template holds those settings
    // (quietly for a template just made here: the badge stays Saved)
    if (saveAnywayId === id) void serverSave.flush(false, madeHere && !uploaded);
  } catch (error) {
    console.error("Failed to open the default template:", error);
    const unknown = t("reportCatalog.defaultTemplates.errors.unknown");
    const reason =
      error instanceof ApiError ? await reportServerErrorText(error, error.response?.statusText || unknown) : unknown;
    // The address keeps the template's id, so a refresh tries again
    notification.error(t("reportCatalog.defaultTemplates.openFailed", { reason }));
  } finally {
    openingDefaultTemplate.value = false;
  }
}
watch(
  () => route.params.id,
  (id) => {
    if (typeof id !== "string" || !id || id === currentFileId.value) return;
    if (id === openedDefaultTemplate.value?.sourceId) return;
    // Always read from the server, so its latest content is what opens
    if (isServerTemplateId(id)) void openDefaultTemplate(id);
  },
);

// Load data when the component mounts
onMounted(() => {
  isLoadingFile.value = true;
  // /designer/<id>: that template, always read from the report server
  // (default or the tenant's own; its changes kept in this browser come back);
  // /designer: a new template made on the server at once (Create template),
  // then opened at /designer/<id>
  const routeId = typeof route.params.id === "string" ? route.params.id : "";
  currentFileId.value = newLocalTemplateId();
  currentFileName.value = t("fileManager.untitledReport");
  reportStore.loadReport({});
  if (isServerTemplateId(routeId)) void openDefaultTemplate(routeId);
  else {
    if (routeId) notification.warning(t("fileManager.templateNotFound"));
    void createAndOpenServerTemplate(t("fileManager.untitledReport"));
  }

  // Update JRXML after the initial load; use setTimeout to ensure all data has finished loading
  setTimeout(() => {
    isLoadingFile.value = false;
    ensureBandsFitPage();
    unwrapLegacyCoverFrames(bands.value, reportProperties.value);
    console.log("Starting initial JRXML generation...");
    updateJRXML();
    saveStatus.value = "saved";
  }, 100);

  // Initial zoom setup - automatically fit the window
  // Use setTimeout to ensure the DOM has fully rendered before calculating the zoom scale
  setTimeout(() => {
    zoomLevel.value = calculateOptimalZoom();
  }, 200);

  // Add the keyboard event listener
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("pointerdown", takeKeyboardForPage, true);
  document.addEventListener("pointermove", notePointer, { passive: true });
  document.addEventListener("mouseout", forgetPointer);

  // Add a mouse wheel event listener, used for the zoom feature
  const handleWheel = (event: Event) => {
    // Check whether the Ctrl key is pressed
    const wheelEvent = event as WheelEvent;
    if (wheelEvent.ctrlKey || wheelEvent.metaKey) {
      // Prevent the default behavior (page zoom)
      wheelEvent.preventDefault();

      // Zoom according to the wheel direction
      const delta = wheelEvent.deltaY < 0 ? 1 : -1;
      handleZoomChange(delta);
    }
  };

  document.addEventListener("wheel", handleWheel, { passive: false });
  (window as any).pdfDesignerWheelListener = handleWheel;

  // Store listener references so they can be removed when the component unmounts
  (window as any).pdfDesignerKeydownListener = handleKeyDown;
  (window as any).pdfDesignerSetFocused = setDesignAreaFocused;
  (window as any).pdfDesignerRemoveFocused = removeDesignAreaFocused;

  window.addEventListener("beforeunload", handleBeforeUnload);
  document.addEventListener("visibilitychange", handleVisibilityChange);
});

// Clean up event listeners when the component unmounts
onUnmounted(() => {
  flushAutoSave();
  window.removeEventListener("beforeunload", handleBeforeUnload);
  document.removeEventListener("visibilitychange", handleVisibilityChange);

  // Remove the keyboard event listener
  document.removeEventListener("pointerdown", takeKeyboardForPage, true);
  document.removeEventListener("pointermove", notePointer);
  document.removeEventListener("mouseout", forgetPointer);
  const keydownListener = (window as any).pdfDesignerKeydownListener;
  if (keydownListener) {
    document.removeEventListener("keydown", keydownListener);
  }

  // Remove the mouse wheel event listener
  const wheelListener = (window as any).pdfDesignerWheelListener;
  if (wheelListener) {
    document.removeEventListener("wheel", wheelListener);
  }
});

// Watch for changes to key data, auto-saving and updating JRXML
watch(
  [
    reportProperties,
    bands,
    reportFields,
    reportParameters,
    subDatasets,
    reportVariables,
    reportGroups,
    tableStyles,
  ],
  () => {
    // Only update while not dragging/resizing, not already in JRXML update, and not loading a file
    if (!isDraggingOrResizing.value && !reportStore.isWritingJrxml() && !isLoadingFile.value) {
      updateJRXML();
      // Update the out-of-bounds elements
      updateOutOfBoundsElements();
      scheduleAutoSave(false);
    }
  },
  { deep: true },
);

// Watch for drag-state changes, updating out-of-bounds elements and auto-saving once dragging ends
watch(isDraggingOrResizing, (newValue, oldValue) => {
  if (oldValue === true && newValue === false && !isLoadingFile.value) {
    updateJRXML();
    updateOutOfBoundsElements();
    scheduleAutoSave(true);
  }
});

// Copy the JRXML content to the clipboard
const copyJRXML = async (): Promise<void> => {
  try {
    await navigator.clipboard.writeText(jrxmlContent.value);
    notification.success(t("notifications.jrxmlCopiedSuccess"));
  } catch (err: unknown) {
    console.error("Copy failed:", err);
    notification.error(t("notifications.jrxmlCopyFailed"));
  }
};

// Regenerate the JRXML content
const regenerateJRXML = (): void => {
  updateJRXML();
  // Show a notification message
  notification.info(t("editor.jrxmlRegenerated"));
};

// Preview PDF: the preview window opens at once. With a project already chosen
// this session it is shown at the top and the PDF is made for it; with none, the
// window asks in its middle (a template has no project of its own)
const openPdfPreview = (): void => {
  flushAutoSave();
  showPreviewWindow();
};

// The project chosen: the preview opens at once and waits for the report
// (prepareReportForPreview) while it shows that the PDF is being made
const showPreviewWindow = (): void => {
  helpStore.noteGuideAction("preview");
  showPdfPreview.value = false;
  nextTick(() => {
    showPdfPreview.value = true;
  });
};

// What Preview PDF (and the AI's check_pdf) runs: the template made ready
// (charts drawn with their numbers, barcodes sized, maps drawn, the project
// read), saved on the report server (the run uses the saved template), and
// its Jmix report. A default template is only run (read only). A failure is
// shown in the popup
// Typing still going on is finished before the template is saved: a settings
// field applies its value as it loses the cursor, and a text on the page ends
// its typing shortly after (TextFieldElement), which is waited for here (at
// most TYPING_END_WAIT_MS). Clicking Preview PDF already moves the cursor; a
// shortcut or the AI's check_pdf doesn't
const TYPING_END_WAIT_MS = 600;
async function finishTyping(): Promise<void> {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) active.blur();
  const until = Date.now() + TYPING_END_WAIT_MS;
  while (selectionStore.editingElement && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const prepareReportForPreview = async (): Promise<TemplatePdfRun> => {
  await finishTyping();
  await Promise.all([ensureChartData(bands.value), ensureBarcodeLibrary(bands.value), ensureMaps(), ensureWatermark()]);
  updateJRXML();
  const reportId = templateReportId;
  if (!reportId) throw new Error(t("pdfPreview.errors.notOnServer"));
  if (!readOnlyTemplate.value) {
    const id = currentFileId.value;
    if (!isServerTemplateId(id)) throw new Error(t("pdfPreview.errors.notOnServer"));
    // Sent even unchanged, so the server runs what the designer shows: a
    // template opened as an empty layout, or one whose JRXML the designer now
    // writes differently (a newer format, texts made one line tall); the save
    // sends nothing when it is what was sent last
    saveAnywayId = id;
    if (!(await serverSave.flush())) throw new Error(t("pdfPreview.errors.notSaved"));
    openedWithoutJrxml = false;
  }
  // The project is the one chosen in the Preview window (the popup adds it)
  return { reportId, parameters: templateReportParameters };
};

// Save the edited JRXML content
// Edited JRXML applied (developer panel); never onto a default template
const saveJRXML = (): void => {
  if (readOnlyTemplate.value) {
    notification.info(t("reportCatalog.defaultTemplates.readOnly"));
    return;
  }
  applyJrxml(jrxmlContent.value);
};

// File → Open, From my computer: the .jrxml becomes a template on the report
// server under its file's name, opens at /designer/<id> with that JRXML and is
// saved there at once
const openJrxmlFile = (file: { name: string; content: string }): void => {
  if (!canParseJrxml(file.content)) {
    notification.error(t("fileManager.invalidFileFormat"));
    return;
  }
  const name = file.name.replace(/\.jrxml$/i, "").trim().slice(0, TEMPLATE_NAME_MAX_LENGTH).trim();
  flushAutoSave();
  void createAndOpenServerTemplate(name || t("fileManager.untitledReport"), file.content);
};

// Turn JRXML text into the report. Without a file name it is the edited JRXML
// of this report (one undo step); with one it opens as a new report
// `from`: a default template looked at (kept off the list until changed) or cloned (saved at once)
// from: "default" / "server" = a report server template (default or the tenant's own) looked at
// `notice`: shown instead of the "opened" message (a server template opened
// as an empty layout, or with its changes kept in this browser)
const applyJrxml = (
  text: string,
  openedFileName?: string,
  from?: "default" | "server",
  serverId?: string,
  // null: no message at all (the caller says what happened instead)
  notice?: { type: "warning" | "info"; text: string } | null,
): void => {
  try {
    // Use our parseJRXMLContent function to parse the JRXML content
    const parsedData = parseJRXMLContent(text);

    if (openedFileName !== undefined) {
      // Keep the report that was open, then start a new one: no undo history
      // (an opened file or server template: never made on the server as new)
      flushAutoSave();
      currentFileName.value =
        openedFileName.trim() || t("fileManager.untitledReport");
      // One of the tenant's own server templates is the user's: it keeps the
      // server's id (saved in this browser at its first change). A default
      // template is only looked at under a browser id until it is changed
      currentFileId.value = from === "server" && serverId ? serverId : newLocalTemplateId();
      openedDefaultTemplate.value =
        from === "default"
          ? { fileId: currentFileId.value, name: currentFileName.value, isDefault: true, sourceId: serverId }
          : null;
    } else {
      // The edited JRXML replaces the whole report: one undo step. Every part
      // is set from it (what it lacks is emptied)
      saveStateToHistory();
    }
    // The font and section limits come from the JRXML (com.cdp.font /
    // com.cdp.sectionLimits); one without them (another tool's) takes, when
    // opened, the Default Settings (loadReport), and when edited, keeps what
    // the template had
    const before = openedFileName === undefined ? reportProperties.value : undefined;
    const parsedFont = parsedData.properties?.defaultFont;
    const fontBase = before?.defaultFont ?? { ...loadReportDefaults().font };
    reportStore.loadReport(
      {
        reportProperties: {
          ...parsedData.properties,
          orientation: parsedData.properties?.orientation === "landscape" ? "landscape" : "portrait",
          defaultFont: parsedFont ? { ...fontBase, ...parsedFont } : fontBase,
          bandLimits: { ...(before?.bandLimits ?? {}), ...(parsedData.properties?.bandLimits ?? {}) },
        } as any,
        bands: parsedData.bands,
        reportFields: parsedData.fields,
        reportParameters: parsedData.parameters,
        reportVariables: parsedData.variables,
        reportGroups: parsedData.groups,
        subDatasets: (parsedData.datasets ?? []).map((dataset) => ({
          uuid: crypto.randomUUID(),
          name: dataset.name,
          fields: dataset.fields,
          query: dataset.query,
        })) as any,
        jrxmlContent: text,
      },
      { keepHistory: openedFileName === undefined },
    );

    // Add a default border to rectangle elements to ensure they render correctly
    bands.value.forEach((band) => {
      band.elements.forEach((element) => {
        // Ensure the element's width is reasonable (but don't force a minimum height, to preserve the JRXML's original settings)
        if (element.width < ELEMENT_CONSTANTS.MIN_WIDTH)
          element.width = ELEMENT_CONSTANTS.MIN_WIDTH; // Enforce the minimum width

        // For box elements, ensure the parsed border properties are applied correctly
        if (element.box) {
          // Convert the border style within a pen element
          const processPen = (pen: any): string => {
            if (!pen) return "";

            // If lineWidth is 0 or undefined, return an empty string to indicate no border
            if (pen.lineWidth === 0 || pen.lineWidth === undefined) {
              return "";
            }

            let width = `${pen.lineWidth}px`;
            let style = "solid";
            let color = "#000000";

            if (pen.lineStyle) {
              switch (pen.lineStyle) {
                case "Dashed":
                  style = "dashed";
                  break;
                case "Dotted":
                  style = "dotted";
                  break;
                case "Double":
                  style = "double";
                  break;
                default:
                  style = "solid";
              }
            }

            if (pen.lineColor) {
              color = pen.lineColor;
            }

            return `${width} ${style} ${color}`;
          };

          // Convert a border style string into the border style name used by the UI
          const convertBorderStyleToName = (borderStyle: string): string => {
            if (!borderStyle || borderStyle === "") return "";

            // If it's already a style name, return it as-is
            if (
              [
                "Thin",
                "Medium",
                "Thick",
                "Dashed",
                "Dotted",
                "Double",
                "1Point",
                "2Point",
                "4Point",
              ].includes(borderStyle)
            ) {
              return borderStyle;
            }

            // Parse a border style string, e.g. "1px solid #000000"
            const parts = borderStyle.split(" ");
            if (parts.length >= 2) {
              const width = parts[0];
              const style = parts[1];

              // If the width is 0, return an empty string to indicate no border
              if (width === "0px") {
                return "";
              }

              // Determine the style name based on the width
              if (width === "1px") {
                if (style === "solid") return "Thin";
                if (style === "dashed") return "Dashed";
                if (style === "dotted") return "Dotted";
              } else if (width === "2px") {
                if (style === "solid") return "Medium";
              } else if (width === "3px" && style === "double") {
                return "Double";
              } else if (width === "4px") {
                if (style === "solid") return "Thick";
              }
            }

            // Default to an empty string rather than Thin, to avoid unexpectedly displaying a border
            return "";
          };

          // Extract the color from a border style string
          const extractBorderColor = (borderStyle: string): string => {
            if (!borderStyle || borderStyle === "") return "#000000";

            // If it's already a style name, return the default color
            if (
              [
                "Thin",
                "Medium",
                "Thick",
                "Dashed",
                "Dotted",
                "Double",
                "1Point",
                "2Point",
                "4Point",
              ].includes(borderStyle)
            ) {
              return "#000000";
            }

            // Parse a border style string, e.g. "1px solid #000000"
            const parts = borderStyle.split(" ");
            if (parts.length >= 3 && parts[2]) {
              return parts[2];
            }

            return "#000000";
          };

          // Set the border style for each side's pen
          // Process the pen property, without using the non-existent borderStyle
          if (element.box.topPen) {
            // Convert the pen property's value and assign it to topBorder
            element.box.topBorder = processPen(element.box.topPen);
          }
          if (element.box.leftPen) {
            // Convert the pen property's value and assign it to leftBorder
            element.box.leftBorder = processPen(element.box.leftPen);
          }
          // Process the pen property, without using the non-existent borderStyle
          if (element.box.bottomPen) {
            // Convert the pen property's value and assign it to bottomBorder
            element.box.bottomBorder = processPen(element.box.bottomPen);
          }
          if (element.box.rightPen) {
            // Convert the pen property's value and assign it to rightBorder
            element.box.rightBorder = processPen(element.box.rightPen);
          }

          // Handle the border property mapping
          const borderMap: Record<string, string> = {
            Thin: "1px",
            "1Point": "1px",
            "2Point": "2px",
            "4Point": "4px",
            Dotted: "1px dotted",
            Dashed: "1px dashed",
            Double: "3px double",
          };

          // Apply the border properties
          const applyBorder = (
            borderAttr: string,
            colorAttr: string,
          ): string => {
            if (!borderAttr) return "";

            let borderValue = borderMap[borderAttr] || "1px";
            // Use a type assertion to work around the indexing issue
            let borderColor = (element.box as any)?.[colorAttr] || "#000000";

            // If borderAttr is a style name (not a pixel value), build the full border style string
            if (
              borderAttr !== "Thin" &&
              borderAttr !== "1Point" &&
              borderAttr !== "2Point" &&
              borderAttr !== "4Point"
            ) {
              if (borderValue.includes(" ")) {
                return borderValue + " " + borderColor;
              }
              return `${borderValue} solid ${borderColor}`;
            }

            return `${borderValue} solid ${borderColor}`;
          };

          // Set the border style for each side
          // Use the existing border property directly, no extra borderStyle needed
          if (element.box.topBorder) {
            // topBorder is already set; just ensure its value is correct
          }
          // Use the existing border property directly, no extra borderStyle needed
          if (element.box.leftBorder) {
            // leftBorder is already set; just ensure its value is correct
          }
          if (element.box.bottomBorder) {
            // bottomBorder is already set; just ensure its value is correct
          }
          if (element.box.rightBorder) {
            // rightBorder is already set; just ensure its value is correct
          }

          // If a global border property is set, apply it to all sides
          if (
            element.box.border &&
            (!element.box.topBorder ||
              !element.box.leftBorder ||
              !element.box.bottomBorder ||
              !element.box.rightBorder)
          ) {
            const globalBorder = applyBorder(element.box.border, "borderColor");
            if (!element.box.topBorder) element.box.topBorder = globalBorder;
            if (!element.box.leftBorder) element.box.leftBorder = globalBorder;
            if (!element.box.bottomBorder)
              element.box.bottomBorder = globalBorder;
            if (!element.box.rightBorder)
              element.box.rightBorder = globalBorder;
          }

          // Convert a border style string into the border style name used by the UI
          if (
            element.box.border &&
            typeof element.box.border === "string" &&
            element.box.border.includes(" ")
          ) {
            element.box.border = convertBorderStyleToName(element.box.border);
          }
          if (
            element.box.topBorder &&
            typeof element.box.topBorder === "string" &&
            element.box.topBorder.includes(" ")
          ) {
            element.box.topBorderColor = extractBorderColor(
              element.box.topBorder,
            );
            element.box.topBorder = convertBorderStyleToName(
              element.box.topBorder,
            );
          }
          if (
            element.box.leftBorder &&
            typeof element.box.leftBorder === "string" &&
            element.box.leftBorder.includes(" ")
          ) {
            element.box.leftBorderColor = extractBorderColor(
              element.box.leftBorder,
            );
            element.box.leftBorder = convertBorderStyleToName(
              element.box.leftBorder,
            );
          }
          if (
            element.box.bottomBorder &&
            typeof element.box.bottomBorder === "string" &&
            element.box.bottomBorder.includes(" ")
          ) {
            element.box.bottomBorderColor = extractBorderColor(
              element.box.bottomBorder,
            );
            element.box.bottomBorder = convertBorderStyleToName(
              element.box.bottomBorder,
            );
          }
          if (
            element.box.rightBorder &&
            typeof element.box.rightBorder === "string" &&
            element.box.rightBorder.includes(" ")
          ) {
            element.box.rightBorderColor = extractBorderColor(
              element.box.rightBorder,
            );
            element.box.rightBorder = convertBorderStyleToName(
              element.box.rightBorder,
            );
          }
        }

        // Ensure the element doesn't exceed the paper boundary
        element.x = Math.max(0, element.x);
        element.y = Math.max(0, element.y);
        if (element.x + element.width > paperWidth.value) {
          element.width = paperWidth.value - element.x;
        }
      });

      // Ensure the band height is at least the minimum height
      const minHeight = BAND_CONSTANTS.MIN_HEIGHT;
      band.height = Math.max(band.height, minHeight);
    });

    // Regenerate the JRXML content, ensuring parameters are included (it also
    // moves anything reaching past its section back inside, sectionFit)
    updateJRXML();
    // The outlines follow the template just opened, never the one before it
    updateOutOfBoundsElements();

    if (openedFileName !== undefined) {
      // Nothing is saved until it is changed
      saveStatus.value = "saved";
      if (notice === null) return;
      if (notice) notification[notice.type](notice.text);
      else if (from === "default") notification.info(t("reportCatalog.defaultTemplates.opened"));
      else notification.success(t("fileManager.jrxmlOpened", { name: currentFileName.value }));
      return;
    }

    // Show a success notification
    notification.success(t("notifications.jrxmlEditSaved"));
  } catch (error: unknown) {
    console.error("Failed to save JRXML:", error);
    if (openedFileName !== undefined) {
      notification.error(t("fileManager.invalidFileFormat"));
      return;
    }
    notification.error(
      t("notifications.jrxmlEditSaveFailed", {
        error: error instanceof Error ? error.message : t("common.unknownError"),
      }),
    );
  }
};

// Watch for border-setting changes, updating the border style in real time
watch(
  () => currentElement.value?.box?.border,
  (newBorderStyle) => {
    if (!currentElement.value || !currentElement.value.box) return;
    // The field was removed (border presets and Style Settings write pens and
    // drop these legacy fields); there is nothing to sync, and syncing would
    // wipe the pen they just wrote
    if (!("border" in currentElement.value.box)) return;

    const box = currentElement.value.box;

    // If the border style is an empty string, clear all borders
    if (!newBorderStyle || newBorderStyle === "") {
      box.topBorder = "";
      box.leftBorder = "";
      box.bottomBorder = "";
      box.rightBorder = "";
      // Update JRXML
      updateJRXML();
      return;
    }

    const borderColor = box.borderColor || "#000000";

    // Border style mapping
    const borderMap: Record<string, string> = {
      Thin: "1px",
      "1Point": "1px",
      "2Point": "2px",
      "4Point": "4px",
      Dotted: "1px dotted",
      Dashed: "1px dashed",
      Double: "3px double",
    };

    // Build the border style string
    const borderValue = borderMap[newBorderStyle] || "1px";
    const fullBorderStyle = `${borderValue} solid ${borderColor}`;

    // Apply it to all sides immediately
    box.topBorder = fullBorderStyle;
    box.leftBorder = fullBorderStyle;
    box.bottomBorder = fullBorderStyle;
    box.rightBorder = fullBorderStyle;

    // Update JRXML
    updateJRXML();
  },
);

// Watch for border-width changes, ensuring the pen object includes a lineWidth property
watch(
  () => currentElement.value?.box?.borderWidth,
  (newBorderWidth) => {
    if (!currentElement.value || !currentElement.value.box) return;
    // The field was removed (border presets and Style Settings write pens and
    // drop these legacy fields); there is nothing to sync, and syncing would
    // wipe the pen they just wrote
    if (!("borderWidth" in currentElement.value.box)) return;

    const box = currentElement.value.box;

    // If the border width is 0, automatically set the border style to "None"
    if (
      newBorderWidth === 0 ||
      newBorderWidth === undefined ||
      newBorderWidth === null
    ) {
      box.borderStyle = "";

      // Remove the pen object
      delete box.pen;
    } else {
      // Ensure the pen object exists
      if (!box.pen) {
        box.pen = {};
      }

      // Update the pen object's lineWidth property
      box.pen.lineWidth = newBorderWidth;

      // If no border style is set, use the default style
      if (!box.pen.lineStyle) {
        box.pen.lineStyle = box.borderStyle || "Solid";
      }

      // If no border color is set, use the default color
      if (!box.pen.lineColor) {
        box.pen.lineColor = box.borderColor || "#000000";
      }
    }

    // Update JRXML
    updateJRXML();
  },
);

// Watch for border-style changes, ensuring the pen object includes a lineStyle property
watch(
  () => currentElement.value?.box?.borderStyle,
  (newBorderStyle, oldBorderStyle) => {
    if (!currentElement.value || !currentElement.value.box) return;
    // The field was removed (border presets and Style Settings write pens and
    // drop these legacy fields); there is nothing to sync, and syncing would
    // wipe the pen they just wrote
    if (!("borderStyle" in currentElement.value.box)) return;

    const box = currentElement.value.box;

    // If the border style is set to "None" (an empty string), automatically set the width to 0
    if (
      newBorderStyle === undefined ||
      newBorderStyle === null ||
      newBorderStyle === ""
    ) {
      box.borderWidth = 0;

      // Remove the pen object
      delete box.pen;
    } else {
      // When the border style switches from "None" to another option, automatically default the width to 1 if it's currently 0
      if (
        (oldBorderStyle === "" ||
          oldBorderStyle === undefined ||
          oldBorderStyle === null) &&
        box.borderWidth === 0
      ) {
        box.borderWidth = 1;
      }

      // Ensure the pen object exists
      if (!box.pen) {
        box.pen = {};
      }

      // Update the pen object's lineStyle property
      box.pen.lineStyle = newBorderStyle;

      // If no border width is set, use the default width
      if (!box.pen.lineWidth) {
        box.pen.lineWidth = box.borderWidth || 1;
      }

      // If no border color is set, use the default color
      if (!box.pen.lineColor) {
        box.pen.lineColor = box.borderColor || "#000000";
      }
    }

    // Update JRXML
    updateJRXML();
  },
);

// Watch for border-color changes, updating the border style in real time
watch(
  () => currentElement.value?.box?.borderColor,
  (newBorderColor) => {
    if (!currentElement.value || !currentElement.value.box) return;
    // The field was removed (border presets and Style Settings write pens and
    // drop these legacy fields); there is nothing to sync, and syncing would
    // wipe the pen they just wrote
    if (!("borderColor" in currentElement.value.box)) return;

    const box = currentElement.value.box;

    // If a border style is set, update the color on each side
    if (box.border && box.border !== "") {
      const borderMap: Record<string, string> = {
        Thin: "1px",
        "1Point": "1px",
        "2Point": "2px",
        "4Point": "4px",
        Dotted: "1px dotted",
        Dashed: "1px dashed",
        Double: "3px double",
      };

      const borderValue = borderMap[box.border] || "1px";
      const fullBorderStyle = `${borderValue} solid ${newBorderColor || "#000000"}`;

      // Apply it to all sides immediately
      box.topBorder = fullBorderStyle;
      box.leftBorder = fullBorderStyle;
      box.bottomBorder = fullBorderStyle;
      box.rightBorder = fullBorderStyle;

      // Update JRXML
      updateJRXML();
    }
  },
);

// Watch for top-border changes
watch(
  () => currentElement.value?.box?.topBorder,
  (newTopBorder) => {
    if (!currentElement.value || !currentElement.value.box) return;

    // If the border style is an empty string, clear the top border
    if (!newTopBorder || newTopBorder === "") {
      // Border cleared; update JRXML
      updateJRXML();
      return;
    }

    // If the border is a style name (e.g. "Thin"), convert it to a full border style string
    if (
      [
        "Thin",
        "Medium",
        "Thick",
        "Dashed",
        "Dotted",
        "Double",
        "1Point",
        "2Point",
        "4Point",
      ].includes(newTopBorder)
    ) {
      const box = currentElement.value.box;
      const borderColor = box.topBorderColor || "#000000";

      const borderMap: Record<string, string> = {
        Thin: "1px",
        "1Point": "1px",
        "2Point": "2px",
        "4Point": "4px",
        Dotted: "1px dotted",
        Dashed: "1px dashed",
        Double: "3px double",
      };

      const borderValue = borderMap[newTopBorder] || "1px";
      box.topBorder = `${borderValue} solid ${borderColor}`;
      // Update JRXML
      updateJRXML();
    }
  },
);

// Watch for left-border changes
watch(
  () => currentElement.value?.box?.leftBorder,
  (newLeftBorder) => {
    if (!currentElement.value || !currentElement.value.box) return;

    // If the border style is an empty string, clear the left border
    if (!newLeftBorder || newLeftBorder === "") {
      // Border cleared; update JRXML
      updateJRXML();
      return;
    }

    // If the border is a style name (e.g. "Thin"), convert it to a full border style string
    if (
      [
        "Thin",
        "Medium",
        "Thick",
        "Dashed",
        "Dotted",
        "Double",
        "1Point",
        "2Point",
        "4Point",
      ].includes(newLeftBorder)
    ) {
      const box = currentElement.value.box;
      const borderColor = box.leftBorderColor || "#000000";

      const borderMap: Record<string, string> = {
        Thin: "1px",
        "1Point": "1px",
        "2Point": "2px",
        "4Point": "4px",
        Dotted: "1px dotted",
        Dashed: "1px dashed",
        Double: "3px double",
      };

      const borderValue = borderMap[newLeftBorder] || "1px";
      box.leftBorder = `${borderValue} solid ${borderColor}`;
      // Update JRXML
      updateJRXML();
    }
  },
);

// Watch for bottom-border changes
watch(
  () => currentElement.value?.box?.bottomBorder,
  (newBottomBorder) => {
    if (!currentElement.value || !currentElement.value.box) return;

    // If the border style is an empty string, clear the bottom border
    if (!newBottomBorder || newBottomBorder === "") {
      // Border cleared; update JRXML
      updateJRXML();
      return;
    }

    // If the border is a style name (e.g. "Thin"), convert it to a full border style string
    if (
      [
        "Thin",
        "Medium",
        "Thick",
        "Dashed",
        "Dotted",
        "Double",
        "1Point",
        "2Point",
        "4Point",
      ].includes(newBottomBorder)
    ) {
      const box = currentElement.value.box;
      const borderColor = box.bottomBorderColor || "#000000";

      const borderMap: Record<string, string> = {
        Thin: "1px",
        "1Point": "1px",
        "2Point": "2px",
        "4Point": "4px",
        Dotted: "1px dotted",
        Dashed: "1px dashed",
        Double: "3px double",
      };

      const borderValue = borderMap[newBottomBorder] || "1px";
      box.bottomBorder = `${borderValue} solid ${borderColor}`;
      // Update JRXML
      updateJRXML();
    }
  },
);

// Watch for right-border changes
watch(
  () => currentElement.value?.box?.rightBorder,
  (newRightBorder) => {
    if (!currentElement.value || !currentElement.value.box) return;

    // If the border style is an empty string, clear the right border
    if (!newRightBorder || newRightBorder === "") {
      // Border cleared; update JRXML
      updateJRXML();
      return;
    }

    // If the border is a style name (e.g. "Thin"), convert it to a full border style string
    if (
      [
        "Thin",
        "Medium",
        "Thick",
        "Dashed",
        "Dotted",
        "Double",
        "1Point",
        "2Point",
        "4Point",
      ].includes(newRightBorder)
    ) {
      const box = currentElement.value.box;
      const borderColor = box.rightBorderColor || "#000000";

      const borderMap: Record<string, string> = {
        Thin: "1px",
        "1Point": "1px",
        "2Point": "2px",
        "4Point": "4px",
        Dotted: "1px dotted",
        Dashed: "1px dashed",
        Double: "3px double",
      };

      const borderValue = borderMap[newRightBorder] || "1px";
      box.rightBorder = `${borderValue} solid ${borderColor}`;
      // Update JRXML
      updateJRXML();
    }
  },
);

// Start resizing a band's height
const startResizingBand = (event: MouseEvent, bandIndex: number): void => {
  event.preventDefault();

  const startY = event.clientY;
  if (!bands.value || !bands.value[bandIndex]) return;

  const currentZoom = zoomLevel.value;
  const targetBand = bands.value[bandIndex];
  const currentBandType = targetBand.type;

  // Detail band does not have its own resize handle; it occupies whatever space remains
  const detailIndex = bands.value.findIndex(
    (b) => b.type === BAND_TYPE_CONSTANTS.DETAIL,
  );
  if (bandIndex === detailIndex) return;

  // Retrieve configurable min and max constraints (default 20px min, 70px max)
  const bandLimitsConfig = reportProperties.value?.bandLimits?.[
    currentBandType
  ] ||
    getEffectiveDefaultBandLimits()[currentBandType] || { min: 20, max: 70 };
  const minHeight =
    typeof bandLimitsConfig.min === "number" ? bandLimitsConfig.min : 20;
  const maxHeight =
    typeof bandLimitsConfig.max === "number" ? bandLimitsConfig.max : 70;

  // Bottom bands (Column Footer, Summary, Page Footer, Last Page Footer) have handle at TOP edge:
  // Dragging UP (deltaY < 0) increases height; dragging DOWN (deltaY > 0) decreases height.
  // Top bands (Page Header, Column Header) have handle at BOTTOM edge:
  // Dragging DOWN (deltaY > 0) increases height; dragging UP (deltaY < 0) decreases height.
  const isBottomBand =
    currentBandType === BAND_TYPE_CONSTANTS.COLUMN_FOOTER ||
    currentBandType === BAND_TYPE_CONSTANTS.PAGE_FOOTER;

  // Available height in the A4 printable area
  const topMargin = reportProperties.value?.topMargin || 0;
  const bottomMargin = reportProperties.value?.bottomMargin || 0;
  const availableHeight = paperHeight.value - topMargin - bottomMargin;

  // Snapshot starting heights of all bands
  const startHeights: number[] = bands.value.map((b) => b.height || 0);
  const startTargetHeight: number = startHeights[bandIndex] ?? minHeight;

  // Total height of all other fixed bands (excluding target band, Detail and the Background underlay)
  let otherBandsHeight = 0;
  bands.value.forEach((b, i) => {
    if (
      i !== bandIndex &&
      i !== detailIndex &&
      b.type !== BAND_TYPE_CONSTANTS.BACKGROUND
    ) {
      otherBandsHeight += startHeights[i] || 0;
    }
  });

  // Detail band minimum height
  const detailMinHeight = BAND_CONSTANTS.MIN_HEIGHT || 20;
  // Detail-constrained upper limit for this band
  const maxPossibleHeight = Math.max(
    minHeight,
    availableHeight - otherBandsHeight - detailMinHeight,
  );
  const effectiveMax = Math.min(maxHeight, maxPossibleHeight);

  // Show the band height adjustment tooltip
  const bandDisplayName = getBandDisplayName(currentBandType);
  resizingBandInfo.visible = true;
  resizingBandInfo.bandName = bandDisplayName;
  resizingBandInfo.height = startTargetHeight;

  // Toast notification throttling state
  let lastToastType: "min" | "max" | null = null;
  let lastToastTime = 0;

  const showLimitToast = (
    type: "min" | "max",
    reason?: "page_full" | "template_limit",
  ) => {
    const now = Date.now();
    if (lastToastType === type && now - lastToastTime < 2000) {
      return;
    }
    lastToastType = type;
    lastToastTime = now;

    if (type === "max") {
      if (reason === "page_full") {
        notification.info(
          t("editor.bandLimits.noSpace", { band: bandDisplayName, height: detailMinHeight }),
        );
      } else {
        notification.info(t("editor.bandLimits.maxReached", { band: bandDisplayName }));
      }
    } else {
      notification.info(t("editor.bandLimits.minReached", { band: bandDisplayName }));
    }
  };

  // Undo step before the first move (taken on mouse-up it held the new height,
  // so undo didn't bring the old one back); a click that moves nothing adds none
  let historySaved = false;
  const handleMouseMove = (e: MouseEvent): void => {
    if (!bands.value || !bands.value[bandIndex]) return;
    if (!historySaved) {
      saveStateToHistory();
      historySaved = true;
    }
    const deltaY = (e.clientY - startY) / currentZoom;

    // For bottom bands (handle at top edge): dragging UP (-deltaY) expands
    // For top bands (handle at bottom edge): dragging DOWN (+deltaY) expands
    const effectiveDelta = isBottomBand ? -deltaY : deltaY;
    const requestedHeight = Math.round(startTargetHeight + effectiveDelta);

    if (requestedHeight > effectiveMax) {
      const reason =
        effectiveMax === maxPossibleHeight && maxPossibleHeight < maxHeight
          ? "page_full"
          : "template_limit";
      showLimitToast("max", reason);
    } else if (requestedHeight < minHeight) {
      showLimitToast("min");
    } else {
      lastToastType = null;
    }

    const newTargetHeight = Math.max(
      minHeight,
      Math.min(effectiveMax, requestedHeight),
    );

    const newDetailHeight = Math.max(
      detailMinHeight,
      availableHeight - otherBandsHeight - newTargetHeight,
    );

    bands.value = bands.value.map((b, i) => {
      if (i === bandIndex) return { ...b, height: newTargetHeight };
      if (i === detailIndex) return { ...b, height: newDetailHeight };
      return b;
    });

    resizingBandInfo.height = newTargetHeight;
    resizingBandInfo.bandName = bandDisplayName;

    // Position the band-height display element so it follows the mouse
    const bandHeightElement = document.querySelector(
      ".band-height-display",
    ) as HTMLElement;
    if (bandHeightElement) {
      bandHeightElement.style.left = e.clientX + 10 + "px";
      bandHeightElement.style.top = e.clientY - 30 + "px";
    }

    // Adjust elements within resized band so they don't exceed the band's bounds
    const currentResizedBand = bands.value[bandIndex];
    if (currentResizedBand && currentResizedBand.elements) {
      currentResizedBand.elements.forEach((element) => {
        if (element.y + element.height > newTargetHeight) {
          element.y = Math.max(0, newTargetHeight - element.height);
        }
      });
    }
  };

  const handleMouseUp = (): void => {
    // Hide the band height adjustment tooltip
    resizingBandInfo.visible = false;
    resizingBandInfo.bandName = "";
    resizingBandInfo.height = 0;
    document.removeEventListener("mousemove", handleMouseMove);
    document.removeEventListener("mouseup", handleMouseUp);
    ensureBandsFitPage();
    updateOutOfBoundsElements();
    updateJRXML();
  };

  document.addEventListener("mousemove", handleMouseMove);
  document.addEventListener("mouseup", handleMouseUp);
};

// Get the given Band's Y offset
const getBandOffsetY = (bandIndex: number): number => {
  let offset = 0;
  for (let i = 0; i < bandIndex; i++) {
    offset += bands.value[i]?.height || 0;
  }
  return offset;
};

// Handle element rotation
const handleElementRotate = (
  _bandIndex: number,
  _elementIndex: number,
  _parentFrameIndex?: number,
): void => {
  // The element took the undo snapshot (report store) before it rotated
  updateJRXML();
};

// Start resizing an element
const startResizingElement = (
  event: MouseEvent,
  bandIndex: number,
  elementIndex: number,
  direction: string,
  parentFrameIndex?: number,
): void => {
  event.preventDefault();

  const band = bands.value[bandIndex];
  let element;

  if (parentFrameIndex !== undefined) {
    const frame = band?.elements[parentFrameIndex];
    if (frame && frame.type === "frame" && frame.elements) {
      element = frame.elements[elementIndex];
    }
  } else {
    element = band?.elements[elementIndex];
  }

  if (element) {
    // Get the current zoom scale
    const currentZoom = zoomLevel.value;
    // A picture shaped as a Circle stays square while resized (as with Alt)
    const keepsSquare = element.type === "image" && getImageShape(element) === "circle";

    // Get the page sheet element's position info, for more accurate coordinate calculations
    const targetSheet =
      ((event.target as HTMLElement)?.closest(".page-sheet") as HTMLElement) ||
      (document.querySelector(".page-sheet") as HTMLElement) ||
      (document.querySelector(".paper") as HTMLElement);
    let paperOffsetX = 0;
    let paperOffsetY = 0;

    if (targetSheet) {
      const paperRect = targetSheet.getBoundingClientRect();
      // Offset accounting for the zoom scale
      paperOffsetX = paperRect.left;
      paperOffsetY = paperRect.top;
    }

    resizingInfo.value = {
      bandIndex,
      elementIndex,
      direction: direction || "se",
      startX: (event.clientX - paperOffsetX) / currentZoom,
      startY: (event.clientY - paperOffsetY) / currentZoom,
      startElementX: element.x,
      startElementY: element.y,
      startWidth: element.width,
      startHeight: element.height,
      parentFrameIndex,
      targetSheet,
      startLineDirection: (element as any).lineDirection || "TopDown",
    };

    // A frame's children are re-laid out from these start positions while
    // resizing (kept from the resizes before, so they never get squeezed for
    // good), and the frame can't get smaller than its items need
    const frameFitStart = element.type === "frame" ? frameFitReference(element as FrameElement) : null;
    const frameMinSize = frameFitStart
      ? (() => {
          const min = frameMinimumSize(frameFitStart.children, frameFitStart.from);
          // Never above the size it has now (a tight box doesn't jump)
          return { width: Math.min(min.width, element.width), height: Math.min(min.height, element.height) };
        })()
      : null;
    // A custom table's columns and rows keep their shares while it is resized
    // A project-data table's heading and rows grow from their start sizes
    const dataTableStart =
      element.type === "table" && (element as TableElement).binding
        ? ({ ...(element as TableElement) } as TableElement)
        : null;
    // Its columns as the drag began (copied: the binding object is shared)
    const dataColumnsStart = dataTableStart?.binding
      ? dataTableStart.binding.columns.map((c) => ({ ...c }))
      : null;
    const customTableStart =
      element.type === "customTable"
        ? {
            columns: [...(element as CustomTableElement).table.columns],
            rows: (element as CustomTableElement).table.rows.map((r) => r.height),
          }
        : null;

    // What the moving edges can snap to; the other elements stay put
    const snapContext = buildSnapContext(
      bandIndex,
      getEventPageIndex(event, element),
      parentFrameIndex,
      element,
    );

    isDraggingOrResizing.value = true;

    // Undo snapshot of the size before the resize, taken on the first move so a
    // click on a handle without dragging adds no undo step
    let historySaved = false;

    // A ready-made box's own part is resized only up to the box's edges
    const parentBox =
      parentFrameIndex !== undefined
        ? (band?.elements[parentFrameIndex] as FrameElement | undefined)
        : undefined;
    const keepInParentBox = (item: DesignElement) => {
      if (!parentBox || !isBoxPart(item)) return;
      Object.assign(item, clampRectInBox(item, parentBox));
    };

    const applyResizeMove = (e: MouseEvent) => {
      if (!resizingInfo.value) return;

      const currentBand = bands.value[resizingInfo.value.bandIndex];
      if (!currentBand) return;

      if (!historySaved) {
        saveStateToHistory();
        historySaved = true;
      }

      let element: DesignElement | undefined;
      let containerWidth =
        paperWidth.value -
        (reportProperties.value?.leftMargin || 0) -
        (reportProperties.value?.rightMargin || 0);
      let containerHeight = currentBand.height;

      if (resizingInfo.value.parentFrameIndex !== undefined) {
        const frame = currentBand.elements[resizingInfo.value.parentFrameIndex];
        if (frame && frame.type === "frame" && frame.elements) {
          element = frame.elements[resizingInfo.value.elementIndex];
          containerWidth = frame.width;
          containerHeight = frame.height;
        }
      } else {
        element = currentBand.elements[resizingInfo.value.elementIndex];
        // On a cover or contents page the whole printable page
        if (element) {
          const special = specialPageArea(reportProperties.value, element.pageIndex);
          if (special) {
            containerWidth = special.width;
            containerHeight = special.height;
          } else if (
            currentBand.type !== BAND_TYPE_CONSTANTS.DETAIL &&
            currentBand.type !== BAND_TYPE_CONSTANTS.BACKGROUND
          ) {
            // A header / footer section grows with the element, up to its maximum
            containerHeight = Math.max(currentBand.height, getBandMaxHeight(resizingInfo.value.bandIndex));
          } else {
            containerHeight = bandAreaHeight(resizingInfo.value.bandIndex, element.pageIndex);
          }
        }
      }

      if (!element) return;

      // Get the current zoom scale
      const currentZoom = zoomLevel.value;

      // Get the paper element's current position info, for more accurate coordinate calculations
      const paperEl =
        resizingInfo.value.targetSheet ||
        (document.querySelector(".page-sheet") as HTMLElement) ||
        (document.querySelector(".paper") as HTMLElement);
      let currentPaperOffsetX = 0;
      let currentPaperOffsetY = 0;

      if (paperEl) {
        const paperRect = paperEl.getBoundingClientRect();
        // Offset accounting for the zoom scale
        currentPaperOffsetX = paperRect.left;
        currentPaperOffsetY = paperRect.top;
      }

      // Calculate the new width, height, and position, accounting for zoom scale and 8-way direction
      const dir = resizingInfo.value.direction || "se";
      const startElementX = resizingInfo.value.startElementX ?? element.x;
      const startElementY = resizingInfo.value.startElementY ?? element.y;
      const startWidth = resizingInfo.value.startWidth;
      const startHeight = resizingInfo.value.startHeight;

      const currentMouseX = (e.clientX - currentPaperOffsetX) / currentZoom;
      const currentMouseY = (e.clientY - currentPaperOffsetY) / currentZoom;
      const deltaX = currentMouseX - resizingInfo.value.startX;
      const deltaY = currentMouseY - resizingInfo.value.startY;

      // Moving edges snap to other elements, else the grid. Aspect-locked
      // resizes (Shift, Alt) follow the mouse instead.
      const snapOptions = getSnapOptions(e, snapContext);
      const snapGuides: SnapGuides = { x: [], y: [] };
      const snapResizeEdge = (value: number, axis: "x" | "y") => {
        if (e.shiftKey || e.altKey) return value;
        const result = snapEdge(value, snapContext.targets[axis], snapOptions, axis);
        snapGuides[axis].push(...result.lines);
        return result.value;
      };

      // 2-point endpoint resizing for line elements
      if (dir === "line-start" || dir === "line-end") {
        const startLineDir = (resizingInfo.value as any).startLineDirection || "TopDown";
        let p1x = startElementX;
        let p1y = startElementY;
        let p2x = startElementX + startWidth;
        let p2y = startElementY + startHeight;

        if (startLineDir === "BottomUp") {
          p1x = startElementX;
          p1y = startElementY + startHeight;
          p2x = startElementX + startWidth;
          p2y = startElementY;
        }

        const fixedX = dir === "line-start" ? p2x : p1x;
        const fixedY = dir === "line-start" ? p2y : p1y;
        // The dragged end follows the mouse from where it started (band
        // coordinates, like the fixed end), snapped like an edge
        const endX = snapEdge(
          (dir === "line-start" ? p1x : p2x) + deltaX,
          snapContext.targets.x,
          snapOptions,
          "x",
        );
        const endY = snapEdge(
          (dir === "line-start" ? p1y : p2y) + deltaY,
          snapContext.targets.y,
          snapOptions,
          "y",
        );
        let movingX = Math.max(0, Math.min(containerWidth, endX.value));
        let movingY = Math.max(0, Math.min(containerHeight, endY.value));

        let dx = movingX - fixedX;
        let dy = movingY - fixedY;

        if (e.shiftKey) {
          const absDx = Math.abs(dx);
          const absDy = Math.abs(dy);
          if (absDy < absDx * 0.4) {
            dy = 0;
            movingY = fixedY;
          } else if (absDx < absDy * 0.4) {
            dx = 0;
            movingX = fixedX;
          } else {
            const dist = Math.max(absDx, absDy);
            dx = Math.sign(dx) * dist;
            dy = Math.sign(dy) * dist;
            movingX = fixedX + dx;
            movingY = fixedY + dy;
          }
        } else {
          if (Math.abs(dy) <= 8) {
            dy = 0;
            movingY = fixedY;
          } else if (Math.abs(dx) <= 8) {
            dx = 0;
            movingX = fixedX;
          }
        }

        const newCalculatedX = Math.round(Math.min(fixedX, movingX));
        const newCalculatedY = Math.round(Math.min(fixedY, movingY));
        const newCalculatedWidth = Math.max(1, Math.round(Math.abs(dx)));
        const newCalculatedHeight = Math.max(1, Math.round(Math.abs(dy)));
        const computedDir = dx * dy >= 0 ? "TopDown" : "BottomUp";

        element.x = newCalculatedX;
        element.y = newCalculatedY;
        element.width = newCalculatedWidth;
        element.height = newCalculatedHeight;
        (element as any).lineDirection = computedDir;
        keepInParentBox(element);

        showSnapGuides(
          snapContext,
          {
            x: movingX === endX.value ? endX.lines : [],
            y: movingY === endY.value ? endY.lines : [],
          },
          snapOptions,
        );
        return;
      }

      const minSize = element.type === "line" ? 1 : 5;
      // Smallest width / height: a box what its items need, a contents list
      // its number and page columns (narrower, its titles vanish)
      const minWidth = Math.max(
        minSize,
        frameMinSize?.width ?? 0,
        element.type === "contentsList"
          ? Math.min(startWidth, minContentsListWidth((element as ContentsListElement).list))
          : 0,
      );
      const minHeight = Math.max(minSize, frameMinSize?.height ?? 0);

      let newX = startElementX;
      let newY = startElementY;
      let newWidth = startWidth;
      let newHeight = startHeight;

      // Horizontal resize
      if (dir.includes("e")) {
        // Dragging right edge: left edge (newX) is fixed at startElementX
        const maxRight = containerWidth;
        const candidateRight = snapResizeEdge(startElementX + startWidth + deltaX, "x");
        const clampedRight = Math.min(maxRight, Math.max(startElementX + minWidth, candidateRight));
        newWidth = clampedRight - startElementX;
        newX = startElementX;
      } else if (dir.includes("w")) {
        // Dragging left edge: right edge is fixed at (startElementX + startWidth)
        const rightEdge = startElementX + startWidth;
        const candidateLeft = snapResizeEdge(startElementX + deltaX, "x");
        const clampedLeft = Math.max(0, Math.min(rightEdge - minWidth, candidateLeft));
        newX = clampedLeft;
        newWidth = rightEdge - clampedLeft;
      }

      // Vertical resize
      if (dir.includes("s")) {
        // Dragging bottom edge: top edge (newY) is fixed at startElementY
        const maxBottom = containerHeight;
        const candidateBottom = snapResizeEdge(startElementY + startHeight + deltaY, "y");
        const clampedBottom = Math.min(maxBottom, Math.max(startElementY + minHeight, candidateBottom));
        newHeight = clampedBottom - startElementY;
        newY = startElementY;
      } else if (dir.includes("n")) {
        // Dragging top edge: bottom edge is fixed at (startElementY + startHeight)
        const bottomEdge = startElementY + startHeight;
        const candidateTop = snapResizeEdge(startElementY + deltaY, "y");
        const clampedTop = Math.max(0, Math.min(bottomEdge - minHeight, candidateTop));
        newY = clampedTop;
        newHeight = bottomEdge - clampedTop;
      }

      // If the SHIFT key is held, preserve the original aspect ratio
      if (e.shiftKey) {
        const aspectRatio = startWidth / startHeight;
        const heightBasedOnWidth = newWidth / aspectRatio;
        const widthBasedOnHeight = newHeight * aspectRatio;

        if (
          Math.abs(newHeight - heightBasedOnWidth) <
          Math.abs(newWidth - widthBasedOnHeight)
        ) {
          newHeight = Math.max(minSize, heightBasedOnWidth);
          if (dir.includes("n")) {
            newY = startElementY + startHeight - newHeight;
            if (newY < 0) {
              newY = 0;
              newHeight = startElementY + startHeight;
              newWidth = newHeight * aspectRatio;
              if (dir.includes("w")) {
                newX = startElementX + startWidth - newWidth;
              }
            }
          }
        } else {
          newWidth = Math.max(minSize, widthBasedOnHeight);
          if (dir.includes("w")) {
            newX = startElementX + startWidth - newWidth;
            if (newX < 0) {
              newX = 0;
              newWidth = startElementX + startWidth;
              newHeight = newWidth / aspectRatio;
              if (dir.includes("n")) {
                newY = startElementY + startHeight - newHeight;
              }
            }
          }
        }
      } else if (e.altKey || keepsSquare) {
        // If ALT key is held (or the picture is a Circle), lock aspect ratio to 1:1
        const widthChange = Math.abs(newWidth - startWidth);
        const heightChange = Math.abs(newHeight - startHeight);

        if (widthChange >= heightChange) {
          newHeight = newWidth;
          if (dir.includes("n")) {
            newY = startElementY + startHeight - newHeight;
            if (newY < 0) {
              newY = 0;
              newHeight = startElementY + startHeight;
              newWidth = newHeight;
              if (dir.includes("w")) {
                newX = startElementX + startWidth - newWidth;
              }
            }
          }
        } else {
          newWidth = newHeight;
          if (dir.includes("w")) {
            newX = startElementX + startWidth - newWidth;
            if (newX < 0) {
              newX = 0;
              newWidth = startElementX + startWidth;
              newHeight = newWidth;
              if (dir.includes("n")) {
                newY = startElementY + startHeight - newHeight;
              }
            }
          }
        }
      }

      // Shift / Alt may have made it smaller than its content allows
      if (newWidth < minWidth) {
        if (dir.includes("w")) newX = startElementX + startWidth - minWidth;
        newWidth = minWidth;
      }
      if (newHeight < minHeight) {
        if (dir.includes("n")) newY = startElementY + startHeight - minHeight;
        newHeight = minHeight;
      }

      // First, store the temporary size and position
      const tempWidth = Math.round(newWidth);
      const tempHeight = Math.round(newHeight);
      const tempX = Math.round(newX);
      const tempY = Math.round(newY);

      // A table keeps its columns' shares of the width (each at least the
      // minimum column width) and its height in whole rows
      if (element.type === "table") {
        const table = element as TableElement;
        const minWidth = (table.binding?.columns.length ?? PLACEHOLDER_COLUMN_COUNT) * MIN_TABLE_COLUMN_WIDTH;
        const width = Math.max(tempWidth, minWidth);
        // Taller or shorter makes the heading and every row taller or shorter
        // (a project-data table is always exactly as tall as its rows)
        const sizes = dataTableStart && dir !== "e" && dir !== "w" ? scaleTableRows(dataTableStart, tempHeight) : null;
        if (sizes) {
          table.headerHeight = sizes.headerHeight;
          table.rowHeight = sizes.rowHeight;
        }
        const height = sizes ? sizes.height : snapTableHeight(table, tempHeight);
        // Always from the columns as the drag began, so their shares stay exact
        if (table.binding && dataColumnsStart) {
          table.binding.columns = scaleColumnWidths(dataColumnsStart, width);
        }
        element.width = width;
        element.x = dir.includes("w") ? startElementX + startWidth - width : tempX;
        element.y = dir.includes("n") ? startElementY + startHeight - height : tempY;
        element.height = height;
      } else if (element.type === "contentsList") {
        const list = (element as ContentsListElement).list;
        element.width = Math.max(80, tempWidth);
        element.x = dir.includes("w") ? startElementX + startWidth - element.width : tempX;
        const onContents = pageKind(reportProperties.value, element.pageIndex) === "contents";
        if (onContents) {
          // On a contents page the box keeps the size it is given: rows that
          // don't fit go on to the next contents page (they reflow while dragging)
          const top = dir.includes("n") ? Math.max(0, Math.min(tempY, startElementY + startHeight - list.rowHeight)) : startElementY;
          const bottom = dir.includes("n") ? startElementY + startHeight : top + tempHeight;
          const pageBottom = bandAreaHeight(bandIndex, element.pageIndex);
          element.y = Math.round(top);
          element.height = Math.round(Math.max(list.rowHeight, Math.min(pageBottom, bottom) - top));
          syncFollowingLists(bands.value, reportProperties.value);
        } else {
          // Elsewhere taller or shorter spreads or tightens the rows shown (a
          // row never shorter than one line of its text)
          list.rowHeight = Math.min(
            80,
            Math.max(12, minContentsRowHeight(list), Math.round(tempHeight / Math.max(1, shownCount(list)))),
          );
          syncContentsListSize(element as ContentsListElement);
          element.y = dir.includes("n") ? startElementY + startHeight - element.height : tempY;
        }
      } else if (customTableStart && element.type === "customTable") {
        const table = (element as CustomTableElement).table;
        table.columns = scaleSizes(customTableStart.columns, tempWidth, MIN_COLUMN_WIDTH);
        scaleSizes(customTableStart.rows, tempHeight, MIN_ROW_HEIGHT).forEach((h, i) => {
          table.rows[i]!.height = h;
        });
        syncTableSize(element as CustomTableElement);
        element.x = dir.includes("w") ? startElementX + startWidth - element.width : tempX;
        element.y = dir.includes("n") ? startElementY + startHeight - element.height : tempY;
      } else {
        element.width = tempWidth;
        element.x = tempX;
        element.y = tempY;
        element.height = tempHeight;
      }
      keepInParentBox(element);

      // The header / footer section grows to hold what was made taller (same undo step)
      if (
        resizingInfo.value.parentFrameIndex === undefined &&
        currentBand.type !== BAND_TYPE_CONSTANTS.DETAIL &&
        currentBand.type !== BAND_TYPE_CONSTANTS.BACKGROUND &&
        element.y + element.height > currentBand.height
      ) {
        currentBand.height = Math.ceil(element.y + element.height);
      }

      // Keep a frame's content in step with the frame (stretch wide items, pin edge items)
      if (frameFitStart && element.type === "frame") {
        fitFrameContent(element as FrameElement, frameFitStart);
      }

      showSnapGuides(snapContext, snapGuides, snapOptions);
    };
    const frameResize = throttleToAnimationFrame(applyResizeMove);
    // The wheel or the pointer at an edge scrolls the pages; the moving edge
    // follows the pointer (applyResizeMove reads the page's place every time)
    let lastMove: MouseEvent = event;
    const resizeScroll = startDragScrolling({ onScroll: () => frameResize(lastMove) });
    const handleMouseMove = (e: MouseEvent) => {
      lastMove = e;
      resizeScroll.pointer(e.clientX, e.clientY);
      frameResize(e);
    };

    const handleMouseUp = () => {
      // Apply the last mouse move, then clear the alignment lines
      frameResize.flush();
      resizeScroll.stop();
      clearAlignmentLines();

      resizingInfo.value = null;
      isDraggingOrResizing.value = false;
      isJustDraggedOrResized.value = true;
      setTimeout(() => {
        isJustDraggedOrResized.value = false;
      }, 150);

      // Update JRXML
      updateJRXML();

      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }
};

// "Fit to text" (the Fit badge, double-clicking the bottom handle, and the
// Properties button): static one-line text gets the width of its text, keeping
// its alignment edge and staying within its band or box; everything gets the
// height its text needs. The band grows to fit, up to its maximum.
// A text as it is measured: the words the canvas shows (a linked value, a
// date, a page number on the last page), not the expression; formatted text
// as its HTML
const measuredText = (element: TextFieldElement) => {
  const numberPageCount = Math.max(
    1,
    totalPages.value - (reportStore.special.countPages ? 0 : reportStore.special.count),
  );
  return {
    ...(element as any),
    ...(canvasShowsHtml(element)
      ? {}
      : { shownText: formatCanvasText(element, { numberPage: numberPageCount, numberPageCount }) }),
  };
};

// The height a text needs at a width, in the font the canvas uses (as Fit to
// text measures it); none for a Location's address (its layout sizes it)
const textHeightAt = (element: TextFieldElement, width: number): number | null =>
  isLocationAddress(element)
    ? null
    : calculateTextElementHeight({ ...measuredText(element), width }, reportProperties.value?.defaultFont);

const autoFitElementHeight = (
  bandIndex: number,
  elementIndex: number,
  parentFrameIndex?: number,
) => {
  const band = bands.value[bandIndex];
  if (!band) return;

  const box =
    parentFrameIndex !== undefined
      ? (band.elements[parentFrameIndex] as FrameElement | undefined)
      : undefined;
  const element =
    parentFrameIndex !== undefined
      ? box?.elements?.[elementIndex]
      : band.elements[elementIndex];
  if (!element || element.type !== "textField") return;
  // A Location's address is sized by its layout (to its words already)
  if (isLocationAddress(element)) return;

  const font = reportProperties.value?.defaultFont;
  const measured = measuredText(element as TextFieldElement);
  const sideways = (element as any).rotation === "Left" || (element as any).rotation === "Right";
  if (sideways) {
    // Sideways text runs along the height: the lines stack across the width
    const across = calculateTextElementHeight({ ...measured, width: element.height }, font);
    const containerWidth = box ? box.width : printableWidth.value;
    const fitWidthSideways = Math.min(across, Math.max(10, containerWidth - element.x));
    if (fitWidthSideways === element.width) return;
    saveStateToHistory();
    element.width = fitWidthSideways;
    updateJRXML();
    updateOutOfBoundsElements();
    return;
  }
  const { x, width } = planTextFit(
    element as TextFitElement,
    // 1px spare so rounding in the browser never wraps the last word
    measureTextElementWidth(measured, font) + 1,
    box ? box.width : printableWidth.value,
  );
  let fitX = x;
  let fitWidth = width;
  let height = calculateTextElementHeight({ ...measured, width }, font);

  // Too tall for the room left (section, page or box): wider first, keeping the
  // alignment edge, up to the container's edge; the narrowest width that fits
  const onSpecialArea = !box && band.type === BAND_TYPE_CONSTANTS.DETAIL && isSpecialPage(reportProperties.value, element.pageIndex);
  const roomBottom = box
    ? box.height
    : onSpecialArea || band.type === BAND_TYPE_CONSTANTS.DETAIL || band.type === BAND_TYPE_CONSTANTS.BACKGROUND
      ? bandAreaHeight(bandIndex, element.pageIndex)
      : getBandMaxHeight(bandIndex);
  const room = roomBottom - element.y;
  if (height > room && room > 0) {
    const containerWidth = box ? box.width : printableWidth.value;
    const align = (element as any).textAlignment;
    const right = fitX + fitWidth;
    const centre = fitX + fitWidth / 2;
    const maxWidth = Math.floor(
      align === "Right" ? right : align === "Center" ? 2 * Math.min(centre, containerWidth - centre) : containerWidth - fitX,
    );
    const heightAt = (w: number) => calculateTextElementHeight({ ...measured, width: w }, font);
    if (maxWidth > fitWidth) {
      let low = fitWidth;
      let high = maxWidth;
      if (heightAt(high) <= room) {
        while (high - low > 2) {
          const mid = Math.floor((low + high) / 2);
          if (heightAt(mid) <= room) high = mid;
          else low = mid;
        }
      }
      fitWidth = high;
      fitX = align === "Right" ? right - fitWidth : align === "Center" ? Math.round(centre - fitWidth / 2) : fitX;
      height = heightAt(fitWidth);
    }
  }
  if (fitX === element.x && fitWidth === element.width && height === element.height) return;

  saveStateToHistory();
  element.x = fitX;
  element.width = fitWidth;
  element.height = height;

  // A band grows to fit the text, up to its maximum; past that, warn (a cover
  // or contents page is already the whole page)
  const onSpecialPage =
    band.type === BAND_TYPE_CONSTANTS.DETAIL && isSpecialPage(reportProperties.value, element.pageIndex);
  if (!box && !onSpecialPage && element.y + height > band.height) {
    const maxBandHeight = getBandMaxHeight(bandIndex);
    band.height = Math.max(band.height, Math.min(maxBandHeight, element.y + height));
    if (element.y + height > maxBandHeight) {
      notification.warning(
        t("editor.bandLimits.textOverflow", {
          band: getBandDisplayName(band.type),
          height: maxBandHeight,
        }),
      );
    }
  }
  updateJRXML();
  ensureBandsFitPage();
  updateOutOfBoundsElements();
};

// Clean up event listeners when the component unmounts
onUnmounted(() => {
  if ((window as any).pdfDesignerKeydownListener) {
    document.removeEventListener(
      "keydown",
      (window as any).pdfDesignerKeydownListener,
    );
    delete (window as any).pdfDesignerKeydownListener;
  }
});

// The right panel, opened on the AI tab (a guide's "Or let the AI assistant do it")
const rightPanelRef = ref<{ toggleCollapse: () => void } | null>(null);
function openAIAssistant() {
  if (!SHOW_AI_ASSISTANT) return;
  showRightPanel.value = true;
  if (rightPanelCollapsed.value) rightPanelRef.value?.toggleCollapse();
  rightPanelTab.value = "ai";
}

// First visit: a short tour of the designer (once per browser), once the
// page has settled. The step-by-step guides start afresh with the report.
let tourTimer: ReturnType<typeof setTimeout> | undefined;
onMounted(() => {
  tourTimer = setTimeout(() => helpStore.startTourOnce("designer"), 900);
});
onUnmounted(() => {
  clearTimeout(tourTimer);
  if (helpStore.tourId === "designer") helpStore.endTour();
  helpStore.resetGuides();
});

// PDF preview related state
const showPdfPreview = ref(false);

// Field management related state
const showFieldModal = ref(false);
const editingField = ref<ReportField | undefined>(undefined);
const editingParameter = ref<ReportParameter | undefined>(undefined);

// Variable management related state
const showVariableModal = ref(false);
const editingVariable = ref<ReportVariable | undefined>(undefined);

// Handle updating element value from report elements list
const isEditingParameter = ref(false);

// Handle adding a field
const handleAddField = (): void => {
  editingField.value = undefined;
  isEditingParameter.value = false;
  showFieldModal.value = true;
};

// Handle editing a field
const handleEditField = (field: ReportField): void => {
  editingField.value = { ...field };
  isEditingParameter.value = false;
  showFieldModal.value = true;
};

// "Fill from my headings" on a list with rows: add the new ones, add all, or
// replace (null: cancelled)
const fillDialog = reactive({ visible: false, rowCount: 0, headingCount: 0, newCount: 0 });
let fillResolve: ((mode: FillMode | null) => void) | null = null;
const askFillMode = (rowCount: number, headingCount: number, newCount: number): Promise<FillMode | null> => {
  fillResolve?.(null);
  Object.assign(fillDialog, { visible: true, rowCount, headingCount, newCount });
  return new Promise((resolve) => {
    fillResolve = resolve;
  });
};
const settleFill = (mode: FillMode | null): void => {
  fillDialog.visible = false;
  fillResolve?.(mode);
  fillResolve = null;
};

// In-app confirmation dialog: resolves true on Confirm, false on Cancel
const confirmDialog = reactive({ visible: false, title: "", message: "", confirmText: "", danger: false });
let confirmResolve: ((ok: boolean) => void) | null = null;
const askConfirm = (
  title: string,
  message: string,
  options: { confirmText?: string; danger?: boolean } = {},
): Promise<boolean> => {
  confirmResolve?.(false);
  Object.assign(confirmDialog, { visible: true, title, message, confirmText: options.confirmText ?? "", danger: !!options.danger });
  return new Promise((resolve) => {
    confirmResolve = resolve;
  });
};
const settleConfirm = (ok: boolean): void => {
  confirmResolve?.(ok);
  confirmResolve = null;
};

// Handle deleting a field
const handleDeleteField = async (fieldName: string): Promise<void> => {
  if (
    await askConfirm(
      t("editor.confirmDelete.title"),
      t("editor.confirmDelete.field", { name: fieldName }),
    )
  ) {
    const fieldIndex = reportFields.value.findIndex(
      (field) => field.name === fieldName,
    );
    if (fieldIndex !== -1) {
      reportFields.value.splice(fieldIndex, 1);
      saveStateToHistory();
      updateJRXML();
    }
  }
};

// Handle adding a report parameter
const handleAddParameter = (): void => {
  // Reuse the field management modal, since parameters and fields share a similar structure
  editingParameter.value = undefined;
  showFieldModal.value = true;
  isEditingParameter.value = true;
};

// Handle editing a report parameter
const handleEditParameter = (parameter: ReportParameter): void => {
  editingParameter.value = { ...parameter };
  showFieldModal.value = true;
  isEditingParameter.value = true;
};

// Handle deleting a report parameter
const handleDeleteParameter = async (parameterName: string): Promise<void> => {
  if (
    await askConfirm(
      t("editor.confirmDelete.title"),
      t("editor.confirmDelete.parameter", { name: parameterName }),
    )
  ) {
    const parameterIndex = reportParameters.value.findIndex(
      (param) => param.name === parameterName,
    );
    if (parameterIndex !== -1) {
      reportParameters.value.splice(parameterIndex, 1);
      saveStateToHistory();
      updateJRXML();
    }
  }
};

// Handle adding a variable
const handleAddVariable = (): void => {
  editingVariable.value = undefined;
  showVariableModal.value = true;
};

// Handle editing a variable
const handleEditVariable = (variable: ReportVariable): void => {
  editingVariable.value = { ...variable };
  showVariableModal.value = true;
};

// Handle deleting a variable
const handleDeleteVariable = async (variableName: string): Promise<void> => {
  if (
    await askConfirm(
      t("editor.confirmDelete.title"),
      t("editor.confirmDelete.variable", { name: variableName }),
    )
  ) {
    const variableIndex = reportVariables.value.findIndex(
      (v) => v.name === variableName,
    );
    if (variableIndex !== -1) {
      reportVariables.value.splice(variableIndex, 1);
      saveStateToHistory();
      updateJRXML();
    }
  }
};

// Handle saving a variable
const handleVariableSave = (variable: ReportVariable): void => {
  const existingIndex = reportVariables.value.findIndex(
    (v) => v.name === variable.name,
  );
  if (existingIndex !== -1 && editingVariable.value?.name !== variable.name) {
    notification.error(t("editor.duplicateName.variable"));
    return;
  }
  if (existingIndex !== -1) {
    reportVariables.value[existingIndex] = variable;
  } else {
    reportVariables.value.push(variable);
  }
  saveStateToHistory();
  updateJRXML();
};

// ── Table styles ──
// Every table carries its own look; a saved style is a named look other
// tables can use. Each action below is one undo step.

const copyLook = (look: TableLook): TableLook => ({ ...look, rowColors: [...look.rowColors] });

// What carries a table's style: a data table's binding, a typed table's setup
type StyleHolder = { theme: string; look?: TableLook; customized?: boolean };

// Every table's style holder (data tables and typed tables)
const allStyleHolders = (): StyleHolder[] => [
  ...collectBoundTables(bands.value).map((t) => t.binding),
  ...bands.value.flatMap((b) =>
    (b.elements ?? []).filter((e): e is CustomTableElement => e.type === "customTable").map((e) => e.table),
  ),
];

// Tables currently using a saved style unchanged
const tablesUsingStyle = (id: string) => allStyleHolders().filter((h) => h.theme === id && !h.customized);

const selectedTable = () => {
  const sel = selectedElement.value;
  return sel ? tableAt({ bandIndex: sel.bandIndex, elementIndex: sel.elementIndex, parentFrameIndex: sel.parentFrameIndex }) : null;
};

// The selected table's style holder
const selectedStyleHolder = (): StyleHolder | undefined => {
  const sel = selectedElement.value;
  const el = sel && sel.parentFrameIndex === undefined ? bands.value[sel.bandIndex]?.elements?.[sel.elementIndex] : undefined;
  if (el?.type === "customTable") return (el as CustomTableElement).table;
  return selectedTable()?.binding;
};

// The selected table's look becomes a new saved style, used by that table
const saveTableStyle = (name: string): void => {
  const binding = selectedStyleHolder();
  if (!binding) return;
  saveStateToHistory();
  const style: SavedTableStyle = {
    id: createTableStyleId(tableStyles.value),
    name,
    look: copyLook(resolveLook(binding)),
  };
  reportStore.setTableStyles([...tableStyles.value, style]);
  binding.theme = style.id;
  binding.look = copyLook(style.look);
  binding.customized = undefined;
  notification.success(t("dataTable.style.saved", { name }));
  updateJRXML();
};

// A saved style takes the selected table's look; every table using it follows
const updateTableStyle = (id: string): void => {
  const binding = selectedStyleHolder();
  const style = tableStyles.value.find((s) => s.id === id);
  if (!binding || !style) return;
  saveStateToHistory();
  const look = copyLook(resolveLook(binding));
  reportStore.setTableStyles(tableStyles.value.map((s) => (s.id === id ? { ...s, look } : s)));
  for (const holder of tablesUsingStyle(id)) holder.look = copyLook(look);
  binding.theme = id;
  binding.look = copyLook(look);
  binding.customized = undefined;
  notification.success(t("dataTable.style.updated", { name: style.name }));
  updateJRXML();
};

// A style's name is the user's (Default Settings), not part of the template:
// no undo step, nothing written to the JRXML
const renameTableStyle = (id: string, name: string): void => {
  reportStore.setTableStyles(tableStyles.value.map((s) => (s.id === id ? { ...s, name } : s)));
};

// Tables using a deleted style keep their look, as changes of their own (in
// other templates too, when they are next opened)
const deleteTableStyle = (id: string): void => {
  saveStateToHistory();
  for (const holder of tablesUsingStyle(id)) holder.customized = true;
  reportStore.setTableStyles(tableStyles.value.filter((s) => s.id !== id));
  updateJRXML();
};

// Handle deleting an element
const handleDeleteElement = (bandIndex: number, elementIndex: number): void => {
  const band = bands.value[bandIndex];
  if (band && band.elements) {
    band.elements.splice(elementIndex, 1);
    saveStateToHistory();
    updateJRXML();
    // Clear the selection state
    if (
      selectedElement.value &&
      selectedElement.value.bandIndex === bandIndex &&
      selectedElement.value.elementIndex === elementIndex
    ) {
      selectedElement.value = null;
      selectedElements.value = [];
    }
  }
};

// Handle saving a field
const handleFieldSave = (fieldOrParam: ReportField | ReportParameter): void => {
  if (isEditingParameter.value) {
    // Handle saving a parameter
    const existingParamIndex = reportParameters.value.findIndex(
      (p) => p.name === fieldOrParam.name,
    );

    if (
      existingParamIndex !== -1 &&
      editingParameter.value?.name !== fieldOrParam.name
    ) {
      // If editing and a parameter with this name already exists, show an error
      notification.error(t("editor.duplicateName.parameter"));
      return;
    }

    if (existingParamIndex !== -1) {
      // Update the existing parameter
      reportParameters.value[existingParamIndex] =
        fieldOrParam as ReportParameter;
    } else {
      // Add the new parameter
      reportParameters.value.push(fieldOrParam as ReportParameter);
    }
  } else {
    // Handle saving a field
    const existingFieldIndex = reportFields.value.findIndex(
      (f) => f.name === fieldOrParam.name,
    );

    if (
      existingFieldIndex !== -1 &&
      editingField.value?.name !== fieldOrParam.name
    ) {
      // If editing and a field with this name already exists, show an error
      notification.error(t("editor.duplicateName.field"));
      return;
    }

    if (existingFieldIndex !== -1) {
      // Update the existing field
      reportFields.value[existingFieldIndex] = fieldOrParam as ReportField;
    } else {
      // Add the new field
      reportFields.value.push(fieldOrParam as ReportField);
    }
  }

  saveStateToHistory();
  updateJRXML();
};

// Handle checking fields
const handleCheckFields = (fields: string[]): void => {
  let fieldsAdded = false;

  fields.forEach((fieldName) => {
    // Check whether the field already exists
    const existingFieldIndex = reportFields.value.findIndex(
      (f) => f.name === fieldName,
    );

    if (existingFieldIndex === -1) {
      // The field doesn't exist yet; add it automatically
      reportFields.value.push({
        name: fieldName,
        class: "java.lang.String",
      });
      fieldsAdded = true;
    }
  });

  if (fieldsAdded) {
    // Part of the text edit that named them (its undo step is already taken;
    // one taken here held the added fields, an undo step that did nothing)
    updateJRXML();
  }
};

// Handle the element context menu
const handleElementContextMenu = (
  event: MouseEvent,
  bandIndex: number,
  elementIndex: number,
  parentFrameIndex?: number,
): void => {
  event.preventDefault();
  event.stopPropagation();
  if (readOnlyTemplate.value) return;
  // Right-clicking one of several selected items keeps them all selected, so
  // the menu's Delete, Bring to Front, Send to Back and Reset style act on all
  const inSelection = selectedElements.value.some(
    (sel) =>
      sel.bandIndex === bandIndex && sel.elementIndex === elementIndex && sel.parentFrameIndex === parentFrameIndex,
  );
  if (!(severalSelected.value && inSelection)) selectElement(bandIndex, elementIndex, false, parentFrameIndex);
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    type: "element",
    canPaste: hasCopiedElement(),
  };
};

const severalSelected = computed(() => selectedElements.value.length > 1);

// Something was copied in this tab (Paste is greyed out otherwise; it still
// tries, as an item copied in another tab may be on the clipboard)
const hasCopiedElement = () => !!sessionStorage.getItem("pdfDesignerCopiedElement");

// A shortcut as the menu shows it ("Ctrl+C", "⌘+C", "Del")
const menuKeys = (...keys: string[]) =>
  keys.map((key) => (key === "Delete" ? t("editor.contextMenu.deleteKey") : keyLabel(key))).join("+");

// Handle the canvas context menu
const handleCanvasContextMenu = (event: MouseEvent): void => {
  event.preventDefault();
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    type: "canvas",
    canPaste: hasCopiedElement(),
  };
};

// Handle a context menu action
const handleContextMenuAction = (action: string) => {
  contextMenu.value.visible = false;
  switch (action) {
    case "copy":
      copyElement();
      break;
    case "paste":
      pasteElement({ clientX: contextMenu.value.x, clientY: contextMenu.value.y });
      break;
    case "delete":
      deleteElement();
      break;
    case "bringToFront":
      moveElementZOrder("front");
      break;
    case "sendToBack":
      moveElementZOrder("back");
      break;
    case "moveOutOfBox":
      moveElementOutOfBox();
      break;
    case "addToBox":
      addElementToBox();
      break;
    case "resetStyle":
      resetSelectedStyles();
      break;
  }
};

// "Reset style" on the selected element(s): one undo step for all of them
const resetSelectedStyles = () => {
  const selection = selectedElements.value.length ? selectedElements.value : selectedElement.value ? [selectedElement.value] : [];
  const targets = selection
    .map((sel) => {
      const band = bands.value[sel.bandIndex];
      const element =
        sel.parentFrameIndex !== undefined
          ? (band?.elements?.[sel.parentFrameIndex] as FrameElement | undefined)?.elements?.[sel.elementIndex]
          : band?.elements?.[sel.elementIndex];
      const isPageBorder =
        element?.type === "frame" && sel.parentFrameIndex === undefined && band?.type === BAND_TYPE_CONSTANTS.BACKGROUND;
      return element ? { element, isPageBorder } : null;
    })
    .filter((x): x is { element: DesignElement; isPageBorder: boolean } => x !== null);
  if (!targets.length) return;
  saveStateToHistory();
  for (const { element, isPageBorder } of targets) {
    resetElementStyle(element, { fontSize: reportProperties.value?.defaultFont?.size, isPageBorder });
  }
  updateJRXML();
};

// The selected item when it sits inside a box or frame, with whether it is one
// of the box's parts (kept inside) or an item that was dropped in (moves freely)
const selectedBoxItem = computed(() => {
  const selection = selectedElement.value;
  if (!selection || selection.parentFrameIndex === undefined || severalSelected.value) return null;
  const box = bands.value[selection.bandIndex]?.elements[selection.parentFrameIndex] as
    | FrameElement
    | undefined;
  const item = box?.elements?.[selection.elementIndex];
  // A Location's map and address belong to it
  if (!box || !item || isLocationPart(item)) return null;
  return { box, item, isPart: isBoxPart(item) };
});

// Make an item that was dropped into a box one of its parts: it stays inside
// the box and moves with it as one piece
const addElementToBox = () => {
  const target = selectedBoxItem.value;
  if (!target || target.isPart) return;
  const { box, item } = target;
  saveStateToHistory();
  markBoxPart(item);
  Object.assign(item, clampPositionInBox(item, box));
  Object.assign(item, clampRectInBox(item, box));
  updateJRXML();
};

// Take the selected item out of its box and put it in the band at the same spot
const moveElementOutOfBox = () => {
  const selection = selectedElement.value;
  if (!selection || selection.parentFrameIndex === undefined) return;
  const band = bands.value[selection.bandIndex];
  const box = band?.elements[selection.parentFrameIndex] as FrameElement | undefined;
  const item = box?.elements?.[selection.elementIndex];
  if (!band || !box || !item) return;

  saveStateToHistory();
  box.elements!.splice(selection.elementIndex, 1);
  releaseBoxPart(item);
  item.x = box.x + item.x;
  item.y = box.y + item.y;
  // Detail content is split into pages; the item stays on the box's page
  if ((box as any).pageIndex !== undefined) (item as any).pageIndex = (box as any).pageIndex;
  band.elements.push(item);
  selectElement(selection.bandIndex, band.elements.length - 1);
  updateJRXML();
};

// Bring to Front / Send to Back: the selected items go on top of (or under)
// everything else in their section or box, keeping their own order. The order
// is the drawing order in the PDF (later items print over earlier ones). One
// undo step, none when nothing would change (already at the front / back of
// their page)
const moveElementZOrder = (direction: "front" | "back") => {
  const picked = selectedElements.value.length
    ? selectedElements.value
    : selectedElement.value
      ? [selectedElement.value]
      : [];
  const moving = new Set(picked.map((sel) => elementAtLocation(sel)).filter((el) => el !== undefined));
  if (!moving.size) return;

  // Each list holding a selected item (a section, or a box's items), reordered
  const containers = new Set<DesignElement[]>();
  for (const sel of picked) {
    const band = bands.value[sel.bandIndex];
    const list =
      sel.parentFrameIndex !== undefined
        ? (band?.elements[sel.parentFrameIndex] as FrameElement | undefined)?.elements
        : band?.elements;
    if (list) containers.add(list);
  }
  const page = (el: DesignElement) => el.pageIndex ?? 0;
  const pageOrder = (list: DesignElement[]) => list.map((el) => `${page(el)}:${el.uuid}`).join("|");
  const changes = [...containers]
    .map((list) => {
      const mine = list.filter((el) => moving.has(el));
      const rest = list.filter((el) => !moving.has(el));
      const next = direction === "front" ? [...rest, ...mine] : [...mine, ...rest];
      // Detail pages share one list: what counts is the order on each page
      const byPage = (items: DesignElement[]) =>
        [...new Set(items.map(page))].map((p) => pageOrder(items.filter((el) => page(el) === p))).join("#");
      return byPage(next) === byPage(list) ? null : { list, next };
    })
    .filter((change) => change !== null);
  if (!changes.length) return;

  saveStateToHistory();
  for (const { list, next } of changes) list.splice(0, list.length, ...next);
  // The selection follows the items to their new places
  const follow = (sel: { uuid?: string }) => {
    const loc = sel.uuid ? findElementByUuid(sel.uuid) : null;
    return loc ? { ...loc, uuid: sel.uuid } : null;
  };
  selectedElements.value = picked.map(follow).filter((sel) => sel !== null);
  selectedElement.value = selectedElement.value ? follow(selectedElement.value) : null;
  updateJRXML();
};

</script>

<style scoped>
.brand-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 6px;
  flex-shrink: 0;
  border-radius: 6px;
  color: inherit;
  text-decoration: none;
  transition: background-color 0.15s ease;
}

.brand-wrap:hover {
  background-color: rgba(15, 23, 42, 0.06);
}

.brand-wrap:focus-visible {
  outline: 2px solid #6440f4;
  outline-offset: 1px;
}

.brand-img img {
  width: 32px;
  height: 32px;
  filter: drop-shadow(0 2px 8px rgba(124, 92, 247, 0.2));
  border-radius: 4px;
}
/* Group name input dialog styles */
.group-dialog {
  width: 400px;
}

.existing-groups-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.existing-group-tag {
  display: inline-block;
  padding: 4px 12px;
  background-color: #f0f0f0;
  border: 1px solid #d9d9d9;
  border-radius: 16px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.existing-group-tag:hover {
  background-color: #f1edff;
  border-color: #91d5ff;
  color: #6440f4;
}

/* CSS variable definitions */
:root {
  --primary-color: #6366f1;
  --primary-hover: #7c5cf7;
  --text-color: #1c1b26;
  --border-color: #e6e5ee;
  --hover-color: #f3f1fa;
  --font-size-medium: 14px;
}

.pdf-designer {
  display: flex;
  flex-direction: column;
  height: 100vh;
  font-family: var(--app-font);
  color: #1c1b26;
}

/* Right panel tab styles */
/* Properties / AI Assistant: a segmented switch whose white highlight slides
   to the open tab, then the settings (AI only) and collapse buttons */
.right-panel-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(28, 27, 38, 0.07);
  background: #ffffff;
}

/* The tab being opened fades and rises in */
.right-panel-fade-enter-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.right-panel-fade-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

@media (prefers-reduced-motion: reduce) {
  .right-panel-fade-enter-active {
    transition: none;
  }
}

.right-panel-settings-btn:focus-visible {
  outline: 2px solid #7c5cf7;
  outline-offset: 1px;
}

.right-panel-settings-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 30px;
  height: 30px;
  padding: 0;
  border: 1px solid rgba(28, 27, 38, 0.1);
  border-radius: 8px;
  background: #fff;
  color: #6f6a7e;
  cursor: pointer;
  transition: all 0.15s ease;
}

.right-panel-settings-btn:hover {
  border-color: rgba(124, 92, 247, 0.35);
  background: rgba(124, 92, 247, 0.06);
  color: #5b3ee0;
}

.ai-panel-container {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Three parts: logo + name | the tool bar | Help, Preview, account. The two
   sides share the room left over equally, so the bar sits in the exact middle
   of the window; a side that needs more (a long name) takes it and the bar
   moves aside rather than covering it */
.designer-header {
  display: grid;
  grid-template-columns: minmax(min-content, 1fr) auto minmax(max-content, 1fr);
  align-items: center;
  /* Height and look: styles/app-header.css (the same as the home page's) */
  padding: 0 var(--app-header-side);
  background-color: var(--app-header-bg);
  border-bottom: 1px solid var(--app-header-border);
  height: var(--app-header-height);
  flex-shrink: 0;
  gap: 16px;
  position: relative;
  z-index: 1000;
}

.designer-header h1 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.header-left.header-workflow {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 1 auto;
  min-width: 0;
  flex-wrap: nowrap;
}

/* Google Docs style editable document title: the field is as wide as the
   name. It may shrink to --title-keep (or the name, if shorter; then "…");
   needing more than the header has, it makes the header take its next, more
   compact step (fitHeader), so the name gets room as tools turn into icons */
.document-title-wrap {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
}

.document-title-loading {
  display: flex;
  align-items: center;
  height: var(--app-header-control);
  padding: 0 10px;
  border: 1px solid #e6e5ee;
  border-radius: 8px;
  background: #ffffff;
}

.document-title-loading .sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.document-title-field {
  --title-floor: 64px;
  --title-keep: 360px;
  --title-pad: 8px;
  display: grid;
  grid-template-columns: 1fr;
  flex: 0 1 auto;
}

/* The input and two hidden copies of the name share one cell and one font.
   ::before gives the field its wanted width (the whole name, at least
   --title-floor) and can wrap, so it never stops the field shrinking;
   ::after can't wrap and is at most --title-keep wide: the field's least width */
.document-title-field::before,
.document-title-field::after,
.document-title-input {
  grid-area: 1 / 1;
  box-sizing: border-box;
  font-family: inherit;
  font-size: 15px;
  font-weight: 650;
  line-height: 20px;
  padding: 5px var(--title-pad);
  border: 1px solid transparent;
}

.document-title-field::before,
.document-title-field::after {
  content: attr(data-value);
  /* Room for the caret at the end */
  padding-right: calc(var(--title-pad) + 2px);
  padding-block: 0;
  border-block-width: 0;
  height: 0;
  /* clip, not hidden: a scroll container's least width counts as 0 */
  overflow: clip;
  visibility: hidden;
}

.document-title-field::before {
  min-width: var(--title-floor);
  white-space: break-spaces;
  word-break: break-all;
}

.document-title-field::after {
  max-width: var(--title-keep);
  white-space: pre;
}

/* No border until it is clicked into (Google Docs style): a light tint when
   pointed at says it can be typed in, the purple frame while typing */
.document-title-input {
  width: 100%;
  min-width: 0;
  color: #1c1b26;
  border-color: transparent;
  border-radius: 7px;
  background-color: transparent;
  outline: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: all 0.16s ease;
}

.document-title-input:hover:not(:focus):not([readonly]) {
  background-color: rgba(28, 27, 38, 0.05);
}

.document-title-input:focus {
  border-color: #7c5cf7;
  background-color: #ffffff;
  box-shadow: 0 0 0 3px rgba(124, 92, 247, 0.14);
}

/* The tool bar: one white oval with the Help pill's thin border; nothing
   in it has a frame of its own (one frame only) */
.header-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  box-sizing: border-box;
  height: var(--app-header-toolbar-height);
  padding: 0 var(--app-header-toolbar-pad);
  border: 1px solid var(--app-header-toolbar-border);
  border-radius: 999px;
  background: var(--app-header-toolbar-bg);
  flex-wrap: nowrap;
}

.header-toolbar:empty {
  display: none;
}

/* Every button in it: one height, an oval, no frame, a light purple tint
   when pointed at or open (the Help pill's colours) */
.header-toolbar :deep(.page-split),
.header-toolbar :deep(.page-btn),
.header-toolbar :deep(.zoom-display-wrapper),
.header-toolbar :deep(.snap-button),
.header-toolbar .toolbar-btn {
  height: var(--app-header-control);
  border: none !important;
  border-radius: 999px !important;
  background: transparent;
  box-shadow: none;
  color: #45425a;
}

.header-toolbar :deep(.n-button) {
  --n-height: var(--app-header-control) !important;
  --n-padding: 0 12px !important;
  --n-border-radius: 999px !important;
  --n-border: none !important;
  --n-border-hover: none !important;
  --n-border-pressed: none !important;
  --n-border-focus: none !important;
  --n-color: transparent !important;
  --n-color-hover: var(--app-header-toolbar-hover) !important;
  --n-color-pressed: var(--app-header-toolbar-hover) !important;
  --n-color-focus: transparent !important;
  --n-text-color: #45425a !important;
  --n-text-color-hover: #5b3ee0 !important;
  --n-text-color-pressed: #5b3ee0 !important;
  --n-text-color-focus: #45425a !important;
  --n-ripple-color: transparent !important;
  font-weight: 600;
}

/* Icon-only buttons (undo / redo, zoom − / +, File as an icon, the panel) are round */
.header-toolbar .header-undo-redo :deep(.n-button),
.header-toolbar :deep(.zoom-step-btn),
.header-toolbar :deep(.file-menu-container.is-compact .n-button),
.header-toolbar .toolbar-btn {
  --n-width: var(--app-header-control) !important;
  --n-padding: 0 !important;
  width: var(--app-header-control);
  padding: 0;
}

.header-toolbar :deep(.page-split .page-btn-caret) {
  padding: 0 10px 0 4px !important;
}

.header-toolbar :deep(.page-split .page-btn-main) {
  padding-left: 12px;
}

.header-toolbar :deep(.zoom-display-wrapper) {
  padding: 0 8px 0 10px;
}

.header-toolbar :deep(.snap-button) {
  padding: 0 10px 0 12px;
  font-weight: 600;
}

.header-toolbar :deep(.page-split:hover),
.header-toolbar :deep(.page-split.is-open),
.header-toolbar :deep(.zoom-display-wrapper:hover),
.header-toolbar :deep(.snap-button:hover),
.header-toolbar :deep(.snap-button.open),
.header-toolbar .toolbar-btn:hover {
  background: var(--app-header-toolbar-hover);
  color: #5b3ee0;
}

/* The Page button's two halves share one oval: only the half pointed at is tinted more */
.header-toolbar :deep(.page-split .page-btn:hover),
.header-toolbar :deep(.page-split.is-open .page-btn) {
  background: transparent;
  color: #5b3ee0;
}

/* Typing a zoom value: a white oval with the purple ring */
.header-toolbar :deep(.zoom-display-wrapper.focused) {
  background: #ffffff;
  box-shadow: 0 0 0 2px rgba(124, 92, 247, 0.35);
}

.header-toolbar .developer-panel-btn.is-open {
  background: rgba(124, 92, 247, 0.16);
  color: #6440f4;
}

.header-undo-redo {
  display: flex;
  gap: 2px;
  align-items: center;
  flex-shrink: 0;
}

/* Nothing to undo / redo: greyed out, still hoverable for its tooltip */
.header-undo-redo .is-unavailable {
  opacity: 0.35;
  cursor: default;
}
.header-undo-redo .is-unavailable:hover {
  background: transparent;
}

/* Default Settings open: tinted purple */
.developer-panel-btn.is-open {
  background: rgba(124, 92, 247, 0.12);
  color: #6440f4;
}

.header-actions {
  display: flex;
  gap: var(--app-header-gap);
  align-items: center;
  flex: 1 1 auto;
  justify-content: flex-end;
}

/* Download JRXML (outlined) and Preview PDF (main action) */
.header-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: var(--app-header-button);
  padding: 0 16px;
  border: 1px solid transparent;
  /* An oval, like the Help pill */
  border-radius: 999px;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background 0.16s ease,
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    color 0.16s ease,
    transform 0.16s ease;
}

.header-btn:focus-visible {
  outline: 2px solid #7c5cf7;
  outline-offset: 2px;
}

.header-btn-secondary {
  border-color: rgba(28, 27, 38, 0.12);
  background: #ffffff;
  color: #45425a;
}

.header-btn-secondary:hover {
  border-color: rgba(124, 92, 247, 0.35);
  background: rgba(124, 92, 247, 0.06);
  color: #5b3ee0;
}

.header-btn-primary {
  /* Soft Lavender, the Templates page's colour (--tp-ink #7257c7) */
  background: #7257c7;
  color: #ffffff;
  box-shadow: 0 4px 14px rgba(114, 87, 199, 0.22);
}

.header-btn-primary:hover {
  background: #634ab3;
  box-shadow: 0 6px 18px rgba(114, 87, 199, 0.3);
  transform: translateY(-1px);
}

.header-btn-primary:active {
  transform: translateY(0);
  box-shadow: 0 2px 8px rgba(114, 87, 199, 0.18);
}

.header-btn.is-icon {
  width: var(--app-header-button);
  padding: 0;
  justify-content: center;
}

/* Narrow headers (headerTier): the report name takes the room that is left,
   spacing tightens, and nothing is allowed to push the header wider */
.designer-header .header-left {
  min-width: 0;
}

/* The room a long report name keeps on narrower headers */
.designer-header.tier-3 .document-title-field,
.designer-header.tier-4 .document-title-field {
  --title-keep: 200px;
}

.designer-header.tier-5 .document-title-field {
  --title-floor: 48px;
  --title-keep: 140px;
}

.designer-header.tier-6 .document-title-field {
  --title-floor: 48px;
  --title-keep: 80px;
}

.designer-header.tier-3 .header-left.header-workflow,
.designer-header.tier-4 .header-left.header-workflow,
.designer-header.tier-5 .header-left.header-workflow,
.designer-header.tier-6 .header-left.header-workflow {
  flex: 1 1 auto;
}

.designer-header.tier-3 .header-actions,
.designer-header.tier-4 .header-actions,
.designer-header.tier-5 .header-actions,
.designer-header.tier-6 .header-actions {
  flex: 0 0 auto;
}

.designer-header.tier-5,
.designer-header.tier-6 {
  padding: 0 8px;
  gap: 6px;
}

.designer-header.tier-5 .header-left.header-workflow,
.designer-header.tier-5 .header-actions,
.designer-header.tier-6 .header-left.header-workflow,
.designer-header.tier-6 .header-actions {
  gap: 6px;
}

.designer-header.tier-5 .brand-wrap {
  padding: 0;
}

.designer-header.tier-5 .brand-img img {
  width: 28px;
  height: 28px;
}

.designer-header.tier-6 .header-left.header-workflow,
.designer-header.tier-6 .header-actions {
  gap: 4px;
}

.designer-header.tier-6 .document-title-field {
  --title-pad: 6px;
}

.designer-header.tier-6 .document-title-input {
  padding-block: 4px;
}

.designer-layout {
  display: flex;
  /* The canvas's colour, seen at its edge while it glides after a side panel */
  background: #f1f0f7;
  flex: 1;
  /* May shrink to nothing when the bottom panel is full height */
  min-height: 0;
  overflow: hidden;
  transition: all 0.3s ease;
  position: relative;
}

@keyframes pulse {
  0% {
    box-shadow: 0 0 0 v-bind('UI_CONSTANTS.BORDER_MEDIUM + "px"') #6440f4;
  }
  50% {
    box-shadow: 0 0 0 v-bind('UI_CONSTANTS.BORDER_THICK + "px"')
      rgba(100, 64, 244, 0.5);
  }
  100% {
    box-shadow: 0 0 0 v-bind('UI_CONSTANTS.BORDER_MEDIUM + "px"') #6440f4;
  }
}

/* Coordinate display styles */
.coordinates-display,
.band-height-display {
  position: absolute;
  background-color: #ffffff;
  color: #1c1b26;
  font-weight: 600;
  box-shadow:
    0 0 0 1px rgba(28, 27, 38, 0.08),
    0 8px 24px rgba(23, 20, 44, 0.14);
  padding: v-bind('UI_CONSTANTS.SMALL_MARGIN + "px"')
    v-bind('UI_CONSTANTS.MEDIUM_MARGIN + "px"');
  border-radius: v-bind('UI_CONSTANTS.BORDER_RADIUS_SMALL + "px"');
  font-size: v-bind('UI_CONSTANTS.FONT_SIZE_TINY + "px"');
  pointer-events: none;
  z-index: 1000;
  white-space: nowrap;
}

.empty-state p {
  margin: 0 0 10px 0;
}

/* Right-click context menu */
/* A default template being looked at: a slim bar above the pages */
/* A default template: only looked at. The page can't be clicked (the wheel
   still scrolls it), editing tools are faded and off, settings are shown but
   can't be changed (the fieldset turns its native fields off; the rest takes
   no clicks), the panel still scrolls */
.read-only-fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.is-read-only :deep(.page-sheet-wrapper) {
  pointer-events: none;
}
.is-read-only .read-only-lockable,
.is-read-only .header-undo-redo,
.is-read-only .header-toolbar-ops {
  opacity: 0.45;
}
.is-read-only .read-only-fieldset :deep(:is(input, select, textarea, button, label, [role="button"], [role="switch"], [role="radio"], [role="checkbox"], .n-color-picker, .n-base-selection, .n-input, .n-slider, .n-switch, .n-button)) {
  pointer-events: none;
}
.is-read-only .read-only-fieldset :deep(:is(input, select, textarea)) {
  opacity: 0.7;
}
/* The template is being read or made on the server: nothing to edit yet */
.is-template-busy .read-only-lockable,
.is-template-busy .header-undo-redo,
.is-template-busy .header-toolbar-ops,
.is-template-busy .read-only-fieldset {
  opacity: 0.45;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.default-template-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border-bottom: 1px solid #e6e5ee;
  background: #f6f4ff;
  color: #45425a;
  font-size: 12px;
}
.default-template-copy {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding: 5px 12px;
  border: 1px solid rgba(100, 64, 244, 0.35);
  border-radius: 7px;
  background: #ffffff;
  color: #5b3ee0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.default-template-copy:hover {
  background: #f1edff;
  border-color: #6440f4;
}
.default-template-bar > svg {
  flex: none;
  color: #6440f4;
}
.default-template-bar span {
  flex: 1;
  min-width: 0;
}
.default-template-bar strong {
  color: #1c1b26;
  margin-right: 4px;
}
/* A default template's file is being fetched: a skeleton page over the canvas */
.opening-template {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: rgba(246, 245, 250, 0.86);
  color: #6e6a80;
  font-size: 12.5px;
  font-weight: 600;
}
.opening-template-page {
  display: grid;
  gap: 12px;
  width: min(320px, 70%);
  padding: 26px 24px;
  border: 1px solid #e6e5ee;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 8px 24px rgba(23, 20, 44, 0.08);
}
.context-menu-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10000;
}

.context-menu {
  position: fixed;
  min-width: 210px;
  background: var(--prop-bg-primary, #fff);
  border: 1px solid var(--prop-border-color, #d9d9d9);
  border-radius: var(--prop-border-radius-md, 4px);
  box-shadow: var(
    --prop-shadow-md,
    0 3px 6px -4px rgba(0, 0, 0, 0.12),
    0 6px 16px 0 rgba(0, 0, 0, 0.08)
  );
  padding: 4px 0;
  z-index: 10001;
}

.context-menu-items {
  display: flex;
  flex-direction: column;
}

.context-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  font-size: 13px;
  color: var(--prop-text-primary, #333);
  cursor: pointer;
  transition: background-color 0.1s;
}

.context-menu-item:hover {
  background-color: var(--prop-bg-hover, #f0f0f0);
}

.context-menu-divider {
  height: 1px;
  background-color: var(--prop-divider-color, #f0f0f0);
  margin: 4px 0;
}

/* What a group of items is for */
.context-menu-heading {
  padding: 6px 12px 2px;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--prop-text-tertiary, #8a8797);
}

.context-menu-item .menu-label {
  flex: 1;
}

/* The item's keys, at the right */
.context-menu-item .menu-keys {
  margin-left: 16px;
  font-family: inherit;
  font-size: 11px;
  color: var(--prop-text-tertiary, #8a8797);
}

/* Delete: always red, so it can't be mistaken for another item */
.context-menu-item.is-danger,
.context-menu-item.is-danger .menu-icon {
  color: #dc2626;
}

.context-menu-item.is-danger:hover {
  background: #fef2f2;
  color: #b91c1c;
}

/* Paste with nothing copied */
.context-menu-item.is-unavailable {
  color: var(--prop-text-tertiary, #a3a1ad);
}

.menu-icon {
  font-size: 14px;
  width: 20px;
  text-align: center;
}

/* Toolbar action buttons */
.header-toolbar-ops {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.toolbar-divider {
  width: 1px;
  height: 20px;
  background: rgba(28, 27, 38, 0.1);
  margin: 0 4px;
  flex-shrink: 0;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--app-header-control);
  height: var(--app-header-control);
  border: 1px solid transparent;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  color: #45425a;
  transition: all 0.15s ease;
}

.toolbar-btn:hover {
  background-color: rgba(124, 92, 247, 0.08);
  border-color: rgba(124, 92, 247, 0.2);
  color: #5b3ee0;
}

.toolbar-btn.add-page-btn {
  width: auto;
  padding: 0 9px;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
}

</style>
