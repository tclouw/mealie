<template>
  <div class="mealplan-table-view">
    <GroupMealPlanEntryDialog
      v-model="entryDialog.open"
      :entry="entryDialog.entry"
      :date="entryDialog.date"
      :default-entry-type="entryDialog.defaultEntryType"
      :default-entry-mode="entryDialog.defaultEntryMode"
      @create="actions.createOne($event)"
      @update="actions.updateOne($event)"
    />

    <RecipeDialogAddToShoppingList
      v-model="dayShoppingListDialog"
      :recipes="activeDayRecipes"
      :shopping-lists="dayShoppingLists"
      @list-created="addDayShoppingList"
    />

    <BaseDialog
      v-model="confirmUpdateDialog.open"
      title="Update Shopping List"
      submit-text="Update"
      :icon="$globals.icons.refresh"
      color="primary"
      width="500"
      can-submit
      @submit="confirmUpdateShoppingList"
    >
      <v-card-text>
        Update <strong>{{ confirmUpdateDialog.list?.name }}</strong>? This will replace all recipe items on that list with this week's current recipes (manually added items will be kept).
      </v-card-text>
    </BaseDialog>

    <div
      v-for="(week, weekIndex) in weekGroups"
      :key="week.key"
      :class="{ 'mt-6': weekIndex > 0 }"
    >
      <!-- Week Header Bar -->
      <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-2">
        <div class="text-subtitle-1 font-weight-bold">
          {{ formatWeekTitle(week) }}
        </div>
        <div class="d-flex flex-wrap align-center ga-2">
          <template v-if="getLinkedList(week)">
            <v-btn
              data-test="open-shopping-list"
              size="small"
              variant="text"
              color="primary"
              :to="`/shopping-lists/${getLinkedList(week)!.id}`"
              :prepend-icon="$globals.icons.externalLink"
            >
              Open List
            </v-btn>
            <v-btn
              data-test="update-shopping-list"
              size="small"
              variant="tonal"
              color="primary"
              :disabled="listsLoading"
              :loading="syncingWeekKey === week.key"
              :prepend-icon="$globals.icons.refresh"
              @click="openUpdateConfirm(week, getLinkedList(week)!)"
            >
              Update Shopping List
            </v-btn>
          </template>
          <template v-else>
            <v-tooltip
              :disabled="weekHasRecipes(week) || listsLoading"
              location="top"
            >
              <template #activator="{ props: tooltipProps }">
                <span v-bind="tooltipProps">
                  <v-btn
                    data-test="create-shopping-list"
                    size="small"
                    variant="tonal"
                    color="primary"
                    :disabled="!weekHasRecipes(week) || listsLoading"
                    :loading="listsLoading || syncingWeekKey === week.key"
                    :prepend-icon="$globals.icons.cartCheck"
                    @click="createWeekShoppingList(week)"
                  >
                    Create Shopping List
                  </v-btn>
                </span>
              </template>
              Add a recipe to this week first
            </v-tooltip>
          </template>
        </div>
      </div>

      <!-- Optional Whole-Week Unassigned Meals Strip -->
      <v-card
        v-if="week.weekEntry?.meals.length"
        data-test="week-unassigned-strip"
        variant="tonal"
        color="primary"
        class="pa-2 mb-3"
      >
        <div class="d-flex flex-wrap align-center ga-2">
          <span class="text-caption font-weight-bold text-uppercase me-1">Unassigned week meals:</span>
          <div
            v-for="meal in week.weekEntry.meals"
            :key="meal.id"
            class="d-inline-flex align-center ga-1 week-meal-pill px-2 py-1 rounded"
          >
            <NuxtLink
              v-if="meal.recipe"
              :to="recipeRoute(meal.recipe.slug)"
              class="entry-link text-body-2 font-weight-medium"
            >
              {{ meal.recipe.name }}
            </NuxtLink>
            <span v-else class="text-body-2 font-weight-medium">{{ meal.title }}</span>
            <v-chip
              v-if="meal.recipe && (meal.recipeScale ?? 1) !== 1"
              size="x-small"
              label
              color="secondary"
            >
              {{ formatScale(meal.recipeScale) }}x
            </v-chip>
            <v-btn
              size="x-small"
              variant="text"
              color="primary"
              :icon="$globals.icons.potSteam"
              :title="$t('meal-plan.cooking-it-today')"
              @click="cookToday(meal)"
            />
            <v-btn
              size="x-small"
              variant="text"
              :icon="$globals.icons.edit"
              :title="$t('meal-plan.edit-meal-plan')"
              @click="openEditDialog(meal)"
            />
            <v-btn
              size="x-small"
              variant="text"
              :icon="$globals.icons.close"
              :title="$t('meal-plan.remove-from-plan')"
              @click="actions.deleteOne(meal.id)"
            />
          </div>
        </div>
      </v-card>

      <!-- Desktop / Tablet 4-Column Weekly Table -->
      <div v-if="week.days.length && $vuetify.display.smAndUp" class="table-wrapper">
        <table class="mealplan-table">
          <thead>
            <tr>
              <th class="col-day">
                Day
              </th>
              <th class="col-lunch">
                {{ $t("meal-plan.lunch") }}
              </th>
              <th class="col-dinner">
                {{ $t("meal-plan.dinner") }}
              </th>
              <th class="col-notes">
                Notes
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="day in week.days"
              :key="dayIso(day.date)"
              :class="{ 'is-today-row': isToday(day.date) }"
            >
              <!-- Day Column -->
              <td class="col-day day-cell" :class="{ 'is-today-cell': isToday(day.date) }">
                <div class="d-flex align-start justify-space-between">
                  <div>
                    <div class="day-name" :class="{ 'text-primary': isToday(day.date) }">
                      {{ formatWeekday(day.date) }}
                    </div>
                    <div class="day-date text-caption text-medium-emphasis">
                      {{ formatShortDate(day.date) }}
                    </div>
                  </div>
                  <v-menu location="bottom end">
                    <template #activator="{ props: menuProps }">
                      <v-btn
                        v-bind="menuProps"
                        size="x-small"
                        variant="text"
                        :icon="$globals.icons.dotsVertical"
                        :aria-label="`Actions for ${formatWeekday(day.date)}`"
                      />
                    </template>
                    <v-list density="compact">
                      <v-list-item
                        :disabled="!getScaledRecipes(day.meals).length"
                        @click="openDayShoppingList(day)"
                      >
                        <template #prepend>
                          <v-icon size="small">
                            {{ $globals.icons.cartCheck }}
                          </v-icon>
                        </template>
                        <v-list-item-title>{{ $t("meal-plan.add-day-to-list") }}</v-list-item-title>
                      </v-list-item>
                      <v-list-item @click="openCreateDialog(day.date, 'dinner', 'recipe')">
                        <template #prepend>
                          <v-icon size="small">
                            {{ $globals.icons.createAlt }}
                          </v-icon>
                        </template>
                        <v-list-item-title>{{ $t("general.new") }}</v-list-item-title>
                      </v-list-item>
                      <v-divider />
                      <v-list-item @click="addRandomMeal(day.date, 'dinner')">
                        <template #prepend>
                          <v-icon size="small">
                            {{ $globals.icons.potSteam }}
                          </v-icon>
                        </template>
                        <v-list-item-title>{{ $t("meal-plan.random-dinner") }}</v-list-item-title>
                      </v-list-item>
                      <v-list-item @click="addRandomMeal(day.date, 'side')">
                        <template #prepend>
                          <v-icon size="small">
                            {{ $globals.icons.bowlMixOutline }}
                          </v-icon>
                        </template>
                        <v-list-item-title>{{ $t("meal-plan.random-side") }}</v-list-item-title>
                      </v-list-item>
                      <v-menu location="end" submenu>
                        <template #activator="{ props: subProps }">
                          <v-list-item v-bind="subProps">
                            <template #prepend>
                              <v-icon size="small">
                                {{ $globals.icons.diceMultiple }}
                              </v-icon>
                            </template>
                            <v-list-item-title>{{ $t("meal-plan.random-meal") }}</v-list-item-title>
                          </v-list-item>
                        </template>
                        <v-list density="compact">
                          <v-list-item
                            v-for="opt in randomMealOptions"
                            :key="opt.type"
                            @click="addRandomMeal(day.date, opt.type)"
                          >
                            <v-list-item-title>{{ opt.label }}</v-list-item-title>
                          </v-list-item>
                        </v-list>
                      </v-menu>
                    </v-list>
                  </v-menu>
                </div>

                <!-- Day Schedule Notes (Draggable for non-recipe notes only) -->
                <VueDraggable
                  v-model="cellLists[cellKey(dayIso(day.date), 'dayNote')]!"
                  tag="div"
                  class="day-notes-list mt-1"
                  :group="{ name: 'mealplan-entries', put: canPutInDayNotes }"
                  filter="input, button, a"
                  :prevent-on-filter="false"
                  :delay="200"
                  :delay-on-touch-only="true"
                  :data-date="dayIso(day.date)"
                  data-column="dayNote"
                  @end="onDragEnd"
                >
                  <div
                    v-for="note in cellLists[cellKey(dayIso(day.date), 'dayNote')]"
                    :key="note.id"
                    class="day-note-item d-flex align-center justify-space-between ga-1"
                    :data-entry-id="note.id"
                    data-is-recipe="false"
                  >
                    <input
                      v-if="editingDayNoteId === note.id"
                      v-model="editingDayNoteText"
                      v-focus
                      :data-test="`edit-day-note-input-${note.id}`"
                      class="inline-note-input"
                      type="text"
                      @keyup.enter="saveEditedDayNote(note)"
                      @keyup.esc="cancelEditDayNote"
                      @blur="saveEditedDayNote(note)"
                    >
                    <span
                      v-else
                      :data-test="`edit-day-note-${note.id}`"
                      class="day-note-text text-caption"
                      title="Click to edit"
                      @click="startEditDayNote(note)"
                    >
                      {{ stripDayNotePrefix(note.title) }}
                    </span>
                    <button
                      v-if="editingDayNoteId !== note.id"
                      type="button"
                      class="entry-action-btn"
                      aria-label="Delete day note"
                      @click="actions.deleteOne(note.id)"
                    >
                      <v-icon size="14">
                        {{ $globals.icons.close }}
                      </v-icon>
                    </button>
                  </div>
                </VueDraggable>

                <!-- Inline Add Day Note -->
                <div class="mt-1">
                  <input
                    v-if="addingDayNoteDate === dayIso(day.date)"
                    v-model="newDayNoteText"
                    v-focus
                    :data-test="`day-note-input-${dayIso(day.date)}`"
                    class="inline-note-input"
                    type="text"
                    placeholder="e.g. Swim practice"
                    @keyup.enter="submitNewDayNote(dayIso(day.date))"
                    @keyup.esc="cancelNewDayNote"
                    @blur="submitNewDayNote(dayIso(day.date))"
                  >
                  <button
                    v-else
                    type="button"
                    :data-test="`add-day-note-${dayIso(day.date)}`"
                    class="cell-add-inline-btn text-caption"
                    @click="startNewDayNote(dayIso(day.date))"
                  >
                    + Add note
                  </button>
                </div>
              </td>

              <!-- Lunch, Dinner, Notes Columns -->
              <td
                v-for="col in MEAL_COLUMNS"
                :key="col.key"
                :class="[col.className, 'meal-cell']"
              >
                <div class="cell-inner">
                  <VueDraggable
                    v-model="cellLists[cellKey(dayIso(day.date), col.key)]!"
                    tag="div"
                    class="cell-entries"
                    group="mealplan-entries"
                    filter="input, button, a"
                    :prevent-on-filter="false"
                    :delay="200"
                    :delay-on-touch-only="true"
                    :data-date="dayIso(day.date)"
                    :data-column="col.key"
                    @end="onDragEnd"
                  >
                    <div
                      v-for="entry in cellLists[cellKey(dayIso(day.date), col.key)]"
                      :key="entry.id"
                      class="entry-row"
                      :data-entry-id="entry.id"
                      :data-is-recipe="String(Boolean(entry.recipeId || entry.recipe))"
                    >
                      <div class="entry-content">
                        <template v-if="entry.recipe">
                          <NuxtLink
                            :to="recipeRoute(entry.recipe.slug)"
                            class="entry-link"
                          >
                            {{ entry.recipe.name }}
                          </NuxtLink>
                          <v-chip
                            v-if="(entry.recipeScale ?? 1) !== 1"
                            size="x-small"
                            label
                            color="secondary"
                            class="ms-1"
                          >
                            {{ formatScale(entry.recipeScale) }}x
                          </v-chip>
                        </template>
                        <template v-else>
                          <div
                            class="entry-note-title"
                            @click="openEditDialog(entry)"
                          >
                            {{ entry.title }}
                          </div>
                          <div
                            v-if="entry.text"
                            class="entry-note-text text-caption text-medium-emphasis"
                            @click="openEditDialog(entry)"
                          >
                            {{ entry.text }}
                          </div>
                        </template>
                      </div>
                      <div class="entry-actions">
                        <button
                          type="button"
                          class="entry-action-btn"
                          :aria-label="$t('meal-plan.edit-meal-plan')"
                          @click="openEditDialog(entry)"
                        >
                          <v-icon size="14">
                            {{ $globals.icons.edit }}
                          </v-icon>
                        </button>
                        <button
                          type="button"
                          class="entry-action-btn"
                          :aria-label="$t('meal-plan.remove-from-plan')"
                          @click="actions.deleteOne(entry.id)"
                        >
                          <v-icon size="14">
                            {{ $globals.icons.close }}
                          </v-icon>
                        </button>
                      </div>
                    </div>
                  </VueDraggable>

                  <!-- Cell Footer Actions -->
                  <div class="cell-footer">
                    <template v-if="col.key === 'notes'">
                      <input
                        v-if="addingQuickNoteDate === dayIso(day.date)"
                        v-model="newQuickNoteText"
                        v-focus
                        :data-test="`quick-note-input-${dayIso(day.date)}`"
                        class="inline-note-input flex-grow-1"
                        type="text"
                        placeholder="Quick note..."
                        @keyup.enter="submitQuickNote(dayIso(day.date))"
                        @keyup.esc="cancelQuickNote"
                        @blur="submitQuickNote(dayIso(day.date))"
                      >
                      <button
                        v-else
                        type="button"
                        class="cell-add-inline-btn text-caption"
                        @click="startQuickNote(dayIso(day.date))"
                      >
                        + Quick note
                      </button>
                    </template>
                    <button
                      type="button"
                      :data-test="`add-cell-${dayIso(day.date)}-${col.key}`"
                      class="cell-plus-btn ms-auto"
                      :title="`Add to ${col.label}`"
                      :aria-label="`Add to ${col.label} on ${formatWeekday(day.date)}`"
                      @click="openCreateDialog(day.date, col.defaultEntryType, col.defaultEntryMode)"
                    >
                      <v-icon size="16">
                        {{ $globals.icons.createAlt }}
                      </v-icon>
                    </button>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Mobile Stacked Day Cards (< 600px) -->
      <div v-else-if="week.days.length" class="d-flex flex-column ga-3">
        <v-card
          v-for="day in week.days"
          :key="dayIso(day.date)"
          variant="outlined"
          :class="{ 'is-today-mobile': isToday(day.date) }"
        >
          <div class="pa-3 pb-2 d-flex align-start justify-space-between">
            <div class="flex-grow-1 me-2">
              <div class="text-subtitle-2 font-weight-bold" :class="{ 'text-primary': isToday(day.date) }">
                {{ formatWeekday(day.date) }}, {{ formatShortDate(day.date) }}
              </div>
              <div
                v-for="note in getDayCells(day).dayNotes"
                :key="note.id"
                class="d-flex align-center ga-1 text-caption mt-1"
              >
                <input
                  v-if="editingDayNoteId === note.id"
                  v-model="editingDayNoteText"
                  v-focus
                  :data-test="`edit-day-note-input-${note.id}`"
                  class="inline-note-input"
                  type="text"
                  @keyup.enter="saveEditedDayNote(note)"
                  @keyup.esc="cancelEditDayNote"
                  @blur="saveEditedDayNote(note)"
                >
                <template v-else>
                  <span
                    :data-test="`edit-day-note-${note.id}`"
                    class="day-note-text"
                    @click="startEditDayNote(note)"
                  >
                    {{ stripDayNotePrefix(note.title) }}
                  </span>
                  <button
                    type="button"
                    class="entry-action-btn"
                    aria-label="Delete day note"
                    @click="actions.deleteOne(note.id)"
                  >
                    <v-icon size="14">
                      {{ $globals.icons.close }}
                    </v-icon>
                  </button>
                </template>
              </div>
              <div class="mt-1">
                <input
                  v-if="addingDayNoteDate === dayIso(day.date)"
                  v-model="newDayNoteText"
                  v-focus
                  :data-test="`day-note-input-${dayIso(day.date)}`"
                  class="inline-note-input"
                  type="text"
                  placeholder="e.g. Swim practice"
                  @keyup.enter="submitNewDayNote(dayIso(day.date))"
                  @keyup.esc="cancelNewDayNote"
                  @blur="submitNewDayNote(dayIso(day.date))"
                >
                <button
                  v-else
                  type="button"
                  :data-test="`add-day-note-${dayIso(day.date)}`"
                  class="cell-add-inline-btn text-caption"
                  @click="startNewDayNote(dayIso(day.date))"
                >
                  + Add day note
                </button>
              </div>
            </div>
            <v-menu location="bottom end">
              <template #activator="{ props: menuProps }">
                <v-btn
                  v-bind="menuProps"
                  size="x-small"
                  variant="text"
                  :icon="$globals.icons.dotsVertical"
                />
              </template>
              <v-list density="compact">
                <v-list-item
                  :disabled="!getScaledRecipes(day.meals).length"
                  @click="openDayShoppingList(day)"
                >
                  <v-list-item-title>{{ $t("meal-plan.add-day-to-list") }}</v-list-item-title>
                </v-list-item>
                <v-list-item @click="openCreateDialog(day.date, 'dinner', 'recipe')">
                  <v-list-item-title>{{ $t("general.new") }}</v-list-item-title>
                </v-list-item>
                <v-divider />
                <v-list-item @click="addRandomMeal(day.date, 'dinner')">
                  <v-list-item-title>{{ $t("meal-plan.random-dinner") }}</v-list-item-title>
                </v-list-item>
                <v-list-item @click="addRandomMeal(day.date, 'side')">
                  <v-list-item-title>{{ $t("meal-plan.random-side") }}</v-list-item-title>
                </v-list-item>
                <v-menu location="end" submenu>
                  <template #activator="{ props: subProps }">
                    <v-list-item v-bind="subProps">
                      <v-list-item-title>{{ $t("meal-plan.random-meal") }}</v-list-item-title>
                    </v-list-item>
                  </template>
                  <v-list density="compact">
                    <v-list-item
                      v-for="opt in randomMealOptions"
                      :key="opt.type"
                      @click="addRandomMeal(day.date, opt.type)"
                    >
                      <v-list-item-title>{{ opt.label }}</v-list-item-title>
                    </v-list-item>
                  </v-list>
                </v-menu>
              </v-list>
            </v-menu>
          </div>
          <v-divider />
          <div
            v-for="col in MEAL_COLUMNS"
            :key="col.key"
            class="px-3 py-2 mobile-slot"
          >
            <div class="d-flex align-center justify-space-between mb-1">
              <span class="text-overline text-medium-emphasis">{{ col.label }}</span>
              <button
                type="button"
                :data-test="`add-cell-${dayIso(day.date)}-${col.key}`"
                class="cell-plus-btn"
                @click="openCreateDialog(day.date, col.defaultEntryType, col.defaultEntryMode)"
              >
                <v-icon size="16">
                  {{ $globals.icons.createAlt }}
                </v-icon>
              </button>
            </div>
            <div
              v-for="entry in getColumnEntries(day, col.key)"
              :key="entry.id"
              class="entry-row mobile-entry-row"
            >
              <div class="entry-content">
                <template v-if="entry.recipe">
                  <NuxtLink
                    :to="recipeRoute(entry.recipe.slug)"
                    class="entry-link"
                  >
                    {{ entry.recipe.name }}
                  </NuxtLink>
                  <v-chip
                    v-if="(entry.recipeScale ?? 1) !== 1"
                    size="x-small"
                    label
                    color="secondary"
                    class="ms-1"
                  >
                    {{ formatScale(entry.recipeScale) }}x
                  </v-chip>
                </template>
                <template v-else>
                  <div class="entry-note-title" @click="openEditDialog(entry)">
                    {{ entry.title }}
                  </div>
                  <div v-if="entry.text" class="entry-note-text text-caption text-medium-emphasis">
                    {{ entry.text }}
                  </div>
                </template>
              </div>
              <div class="entry-actions mobile-visible-actions">
                <button
                  type="button"
                  class="entry-action-btn"
                  @click="openEditDialog(entry)"
                >
                  <v-icon size="14">
                    {{ $globals.icons.edit }}
                  </v-icon>
                </button>
                <button
                  type="button"
                  class="entry-action-btn"
                  @click="actions.deleteOne(entry.id)"
                >
                  <v-icon size="14">
                    {{ $globals.icons.close }}
                  </v-icon>
                </button>
              </div>
            </div>
            <div v-if="col.key === 'notes'" class="mt-1">
              <input
                v-if="addingQuickNoteDate === dayIso(day.date)"
                v-model="newQuickNoteText"
                v-focus
                :data-test="`quick-note-input-${dayIso(day.date)}`"
                class="inline-note-input"
                type="text"
                placeholder="Quick note..."
                @keyup.enter="submitQuickNote(dayIso(day.date))"
                @keyup.esc="cancelQuickNote"
                @blur="submitQuickNote(dayIso(day.date))"
              >
              <button
                v-else
                type="button"
                class="cell-add-inline-btn text-caption"
                @click="startQuickNote(dayIso(day.date))"
              >
                + Quick note
              </button>
            </div>
          </div>
        </v-card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { format, isSameDay, parseISO } from "date-fns";
import type { SortableEvent } from "sortablejs";
import { VueDraggable } from "vue-draggable-plus";
import GroupMealPlanEntryDialog from "~/components/Domain/Household/GroupMealPlanEntryDialog.vue";
import RecipeDialogAddToShoppingList from "~/components/Domain/Recipe/RecipeDialogAddToShoppingList.vue";
import { useUserApi } from "~/composables/api";
import {
  buildCrossColumnUpdatePayload,
  canDropEntryInColumn,
  classifyDayMeals,
  consolidateWeekRecipes,
  formatDayNoteTitle,
  formatWeekShoppingListName,
  groupPlansIntoWeeks,
  stripDayNotePrefix,
} from "~/composables/mealplan-table-helpers";
import type { DayCellMeals, TableColumn, TableWeekGroup } from "~/composables/mealplan-table-helpers";
import { useAddToShoppingListDialog } from "~/composables/shopping-list-page/use-add-to-shopping-list-dialog";
import { getScaledRecipes } from "~/composables/use-group-mealplan";
import type { MealsByDate, ScaledRecipe, useMealplans } from "~/composables/use-group-mealplan";
import { useMealieAuth } from "~/composables/use-mealie-auth";
import { useMealplanWeekShoppingList } from "~/composables/use-mealplan-week-shopping-list";
import { alert } from "~/composables/use-toast";
import type { ShoppingListSummary } from "~/lib/api/types/household";
import type { PlanEntryOut, PlanEntryType } from "~/lib/api/types/meal-plan";

const vFocus = {
  mounted(el: HTMLElement) {
    el.focus();
  },
};

interface Props {
  mealplans: MealsByDate[];
  actions: ReturnType<typeof useMealplans>["actions"];
  firstDayOfWeek: number;
}

const props = defineProps<Props>();

const api = useUserApi();
const i18n = useI18n();
const auth = useMealieAuth();
const {
  loading: listsLoading,
  syncingWeekKey,
  refreshShoppingLists,
  getLinkedList,
  createWeekShoppingList,
  updateWeekShoppingList,
} = useMealplanWeekShoppingList();

const {
  open: dayShoppingListDialog,
  shoppingLists: dayShoppingLists,
  addAllToList: openDayShoppingListDialog,
  addShoppingList: addDayShoppingList,
} = useAddToShoppingListDialog();

const activeDayRecipes = ref<ScaledRecipe[]>([]);

onMounted(() => {
  refreshShoppingLists();
});

const activeLocale = computed(() =>
  typeof i18n.locale === "string" ? i18n.locale : i18n.locale?.value,
);

const MEAL_COLUMNS = computed<Array<{
  key: Exclude<TableColumn, "dayNote">;
  label: string;
  className: string;
  defaultEntryType: PlanEntryType;
  defaultEntryMode: "recipe" | "note";
}>>(() => [
  { key: "lunch", label: i18n.t("meal-plan.lunch"), className: "col-lunch", defaultEntryType: "lunch", defaultEntryMode: "recipe" },
  { key: "dinner", label: i18n.t("meal-plan.dinner"), className: "col-dinner", defaultEntryType: "dinner", defaultEntryMode: "recipe" },
  { key: "notes", label: "Notes", className: "col-notes", defaultEntryType: "snack", defaultEntryMode: "note" },
]);

const randomMealOptions = computed<Array<{ type: PlanEntryType; label: string }>>(() => [
  { type: "breakfast", label: i18n.t("meal-plan.breakfast") },
  { type: "lunch", label: i18n.t("meal-plan.lunch") },
  { type: "side", label: i18n.t("meal-plan.side") },
  { type: "snack", label: i18n.t("meal-plan.snack") },
  { type: "drink", label: i18n.t("meal-plan.drink") },
  { type: "dessert", label: i18n.t("meal-plan.dessert") },
]);

const weekGroups = computed(() => groupPlansIntoWeeks(props.mealplans, props.firstDayOfWeek));

function dayIso(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

function cellKey(dateIso: string, col: TableColumn): string {
  return `${dateIso}::${col}`;
}

const cellLists = reactive<Record<string, PlanEntryOut[]>>({});

function syncCellLists() {
  const validKeys = new Set<string>();
  for (const week of weekGroups.value) {
    for (const day of week.days) {
      const iso = dayIso(day.date);
      const classified = classifyDayMeals(day.meals);
      const entriesByCol: Record<TableColumn, PlanEntryOut[]> = {
        dayNote: [...classified.dayNotes],
        lunch: [...classified.lunch],
        dinner: [...classified.dinner],
        notes: [...classified.notes],
      };
      for (const col of ["dayNote", "lunch", "dinner", "notes"] as TableColumn[]) {
        const key = cellKey(iso, col);
        validKeys.add(key);
        cellLists[key] = entriesByCol[col];
      }
    }
  }
  for (const existingKey of Object.keys(cellLists)) {
    if (!validKeys.has(existingKey)) {
      cellLists[existingKey] = [];
    }
  }
}

watch(
  weekGroups,
  () => {
    syncCellLists();
  },
  { immediate: true, deep: true },
);

function getDayCells(day: MealsByDate): DayCellMeals {
  return classifyDayMeals(day.meals);
}

function getColumnEntries(day: MealsByDate, col: Exclude<TableColumn, "dayNote">): PlanEntryOut[] {
  return getDayCells(day)[col];
}

function formatWeekTitle(week: TableWeekGroup): string {
  return formatWeekShoppingListName(week.startDate, week.endDate, activeLocale.value);
}

function weekHasRecipes(week: TableWeekGroup): boolean {
  return consolidateWeekRecipes(week.allMeals).length > 0;
}

function formatWeekday(date: Date): string {
  return new Intl.DateTimeFormat(activeLocale.value, { weekday: "long" }).format(date);
}

function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat(activeLocale.value, { month: "short", day: "numeric" }).format(date);
}

function isToday(date: Date): boolean {
  return isSameDay(date, new Date());
}

function formatScale(scale?: number | null): string {
  const val = scale ?? 1;
  return Number.isInteger(val) ? String(val) : Number(val.toFixed(2)).toString();
}

function recipeRoute(slug: string): string {
  const groupSlug = auth.user.value?.groupSlug || "home";
  return `/g/${groupSlug}/r/${slug}`;
}

// =====================================================
// Entry Dialog

const entryDialog = reactive({
  open: false,
  entry: null as PlanEntryOut | null,
  date: null as Date | null,
  defaultEntryType: "dinner" as PlanEntryType,
  defaultEntryMode: "recipe" as "recipe" | "note",
});

function openCreateDialog(date: Date, defaultEntryType: PlanEntryType, defaultEntryMode: "recipe" | "note") {
  entryDialog.entry = null;
  entryDialog.date = date;
  entryDialog.defaultEntryType = defaultEntryType;
  entryDialog.defaultEntryMode = defaultEntryMode;
  entryDialog.open = true;
}

function openEditDialog(entry: PlanEntryOut) {
  entryDialog.entry = entry;
  entryDialog.date = null;
  entryDialog.defaultEntryType = entry.entryType ?? "dinner";
  entryDialog.defaultEntryMode = entry.recipeId ? "recipe" : "note";
  entryDialog.open = true;
}

// =====================================================
// Inline Day Notes & Quick Notes

const addingDayNoteDate = ref<string | null>(null);
const newDayNoteText = ref("");

function startNewDayNote(dateIso: string) {
  addingDayNoteDate.value = dateIso;
  newDayNoteText.value = "";
}

function cancelNewDayNote() {
  addingDayNoteDate.value = null;
  newDayNoteText.value = "";
}

async function submitNewDayNote(dateIso: string) {
  if (addingDayNoteDate.value !== dateIso) {
    return;
  }
  const formatted = formatDayNoteTitle(newDayNoteText.value);
  cancelNewDayNote();
  if (!formatted) {
    return;
  }
  await props.actions.createOne({
    date: dateIso,
    endDate: null,
    entryType: "snack",
    title: formatted,
    text: "",
    recipeId: null,
    recipeScale: 1,
  });
}

const editingDayNoteId = ref<number | null>(null);
const editingDayNoteText = ref("");

function startEditDayNote(note: PlanEntryOut) {
  editingDayNoteId.value = note.id;
  editingDayNoteText.value = stripDayNotePrefix(note.title);
}

function cancelEditDayNote() {
  editingDayNoteId.value = null;
  editingDayNoteText.value = "";
}

async function saveEditedDayNote(note: PlanEntryOut) {
  if (editingDayNoteId.value !== note.id) {
    return;
  }
  const formatted = formatDayNoteTitle(editingDayNoteText.value);
  cancelEditDayNote();
  if (!formatted) {
    await props.actions.deleteOne(note.id);
    return;
  }
  if (formatted === note.title) {
    return;
  }
  await props.actions.updateOne({
    id: note.id,
    groupId: note.groupId,
    userId: note.userId,
    date: note.date,
    endDate: note.endDate,
    entryType: note.entryType,
    title: formatted,
    text: "",
    recipeId: null,
    recipeScale: 1,
  });
}

const addingQuickNoteDate = ref<string | null>(null);
const newQuickNoteText = ref("");

function startQuickNote(dateIso: string) {
  addingQuickNoteDate.value = dateIso;
  newQuickNoteText.value = "";
}

function cancelQuickNote() {
  addingQuickNoteDate.value = null;
  newQuickNoteText.value = "";
}

async function submitQuickNote(dateIso: string) {
  if (addingQuickNoteDate.value !== dateIso) {
    return;
  }
  const text = newQuickNoteText.value.trim();
  cancelQuickNote();
  if (!text) {
    return;
  }
  await props.actions.createOne({
    date: dateIso,
    endDate: null,
    entryType: "snack",
    title: text,
    text: "",
    recipeId: null,
    recipeScale: 1,
  });
}

// =====================================================
// Drag & Drop

function canPutInDayNotes(_to: unknown, _from: unknown, dragEl: HTMLElement): boolean {
  return dragEl?.getAttribute("data-is-recipe") !== "true";
}

function collectDayEntryIds(dateIso: string): number[] {
  return (["dayNote", "lunch", "dinner", "notes"] as TableColumn[])
    .flatMap(col => cellLists[cellKey(dateIso, col)] ?? [])
    .map(entry => entry.id);
}

async function onDragEnd(evt: SortableEvent) {
  const fromDate = evt.from?.getAttribute("data-date");
  const fromCol = evt.from?.getAttribute("data-column") as TableColumn | null;
  const toDate = evt.to?.getAttribute("data-date");
  const toCol = evt.to?.getAttribute("data-column") as TableColumn | null;

  if (!fromDate || !fromCol || !toDate || !toCol) {
    return;
  }

  if (fromDate === toDate && fromCol === toCol && evt.oldIndex === evt.newIndex) {
    return;
  }

  const destList = cellLists[cellKey(toDate, toCol)] ?? [];
  const movedEntry = destList[evt.newIndex as number];
  if (!movedEntry) {
    syncCellLists();
    return;
  }

  if (!canDropEntryInColumn(movedEntry, toCol)) {
    syncCellLists();
    return;
  }

  const affectedDates = fromDate === toDate ? [toDate] : [fromDate, toDate];
  const orderedDays = affectedDates.map(date => ({
    date,
    endDate: null,
    entryIds: collectDayEntryIds(date),
  }));

  if (fromCol !== toCol) {
    const payload = buildCrossColumnUpdatePayload(movedEntry, parseISO(toDate), toCol);
    const { error } = await api.mealplans.updateOne(payload.id, payload);
    if (error) {
      syncCellLists();
      alert.error(i18n.t("events.something-went-wrong"));
      return;
    }
    await props.actions.reorder(orderedDays);
    return;
  }

  await props.actions.reorder(orderedDays);
}

// =====================================================
// Per-Day & Whole-Week Actions

async function openDayShoppingList(day: MealsByDate) {
  activeDayRecipes.value = getScaledRecipes(day.meals);
  await openDayShoppingListDialog();
}

async function addRandomMeal(date: Date, entryType: PlanEntryType) {
  const { data } = await api.mealplans.setRandom({
    date: dayIso(date),
    endDate: null,
    entryType,
  });
  if (data) {
    await props.actions.refreshAll();
  }
}

async function cookToday(meal: PlanEntryOut) {
  await props.actions.updateOne({
    ...meal,
    date: format(new Date(), "yyyy-MM-dd"),
    endDate: null,
  });
}

// =====================================================
// Weekly Shopping List Update Confirmation

const confirmUpdateDialog = reactive({
  open: false,
  week: null as TableWeekGroup | null,
  list: null as ShoppingListSummary | null,
});

function openUpdateConfirm(week: TableWeekGroup, list: ShoppingListSummary) {
  confirmUpdateDialog.week = week;
  confirmUpdateDialog.list = list;
  confirmUpdateDialog.open = true;
}

async function confirmUpdateShoppingList() {
  const week = confirmUpdateDialog.week;
  const list = confirmUpdateDialog.list;
  confirmUpdateDialog.open = false;
  if (!week || !list) {
    return;
  }
  await updateWeekShoppingList(week, list);
}
</script>

<style scoped>
.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

.mealplan-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  background-color: rgb(var(--v-theme-surface));
}

.mealplan-table th,
.mealplan-table td {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  vertical-align: top;
}

.mealplan-table thead th {
  padding: 8px 10px;
  font-size: 0.85rem;
  font-weight: 700;
  text-align: center;
  background-color: rgba(var(--v-theme-on-surface), 0.04);
}

.col-day {
  width: 16%;
}

.col-lunch {
  width: 30%;
}

.col-dinner {
  width: 30%;
}

.col-notes {
  width: 24%;
}

.day-cell {
  padding: 8px 10px;
}

.is-today-cell {
  box-shadow: inset 3px 0 0 rgb(var(--v-theme-primary));
  background-color: rgba(var(--v-theme-primary), 0.05);
}

.is-today-mobile {
  border-left: 3px solid rgb(var(--v-theme-primary)) !important;
}

.day-name {
  font-weight: 700;
  font-size: 0.9rem;
  line-height: 1.25;
}

.day-notes-list {
  min-height: 8px;
}

.day-note-item {
  padding: 2px 0;
  cursor: grab;
}

.day-note-text {
  cursor: pointer;
  word-break: break-word;
  line-height: 1.3;
}

.day-note-item:hover .entry-action-btn,
.day-note-item:focus-within .entry-action-btn {
  opacity: 1;
}

.meal-cell {
  padding: 6px 8px;
  height: 88px;
}

.cell-inner {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 76px;
}

.cell-entries {
  flex: 1;
  min-height: 36px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.entry-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 4px;
  padding: 3px 5px;
  border-radius: 4px;
  cursor: grab;
  transition: background-color 0.12s ease;
}

.entry-row:hover {
  background-color: rgba(var(--v-theme-on-surface), 0.05);
}

.entry-content {
  min-width: 0;
  flex: 1;
  word-break: break-word;
  font-size: 0.875rem;
  line-height: 1.3;
}

.entry-link {
  color: inherit;
  text-decoration: none;
  font-weight: 500;
}

.entry-link:hover {
  text-decoration: underline;
  color: rgb(var(--v-theme-primary));
}

.entry-note-title {
  font-weight: 500;
  cursor: pointer;
}

.entry-note-text {
  cursor: pointer;
  white-space: pre-wrap;
}

.entry-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity 0.12s ease;
}

.entry-row:hover .entry-actions,
.entry-row:focus-within .entry-actions,
.mobile-visible-actions {
  opacity: 1;
}

.entry-action-btn {
  border: none;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.65);
  cursor: pointer;
  padding: 2px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.entry-action-btn:hover {
  color: rgb(var(--v-theme-on-surface));
  background-color: rgba(var(--v-theme-on-surface), 0.08);
}

.cell-footer {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
}

.cell-plus-btn {
  border: none;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.45);
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    color 0.12s ease,
    background-color 0.12s ease;
}

.meal-cell:hover .cell-plus-btn,
.cell-plus-btn:focus-visible {
  color: rgb(var(--v-theme-primary));
  background-color: rgba(var(--v-theme-primary), 0.08);
}

.cell-add-inline-btn {
  border: none;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.5);
  cursor: pointer;
  padding: 1px 2px;
  text-align: left;
}

.cell-add-inline-btn:hover {
  color: rgb(var(--v-theme-primary));
}

.inline-note-input {
  width: 100%;
  font-size: 0.8rem;
  padding: 2px 6px;
  border: 1px solid rgb(var(--v-theme-primary));
  border-radius: 4px;
  background-color: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  outline: none;
}

.week-meal-pill {
  background-color: rgba(var(--v-theme-surface), 0.75);
}

.mobile-slot + .mobile-slot {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.mobile-entry-row {
  cursor: default;
}
</style>
