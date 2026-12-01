<template>
  <div class="mealplan-print-container">
    <section
      v-for="page in printPages"
      :key="page.key"
      class="mealplan-print-week"
      :class="{ 'mealplan-print-week--compact': page.days.length === 0 }"
    >
      <div class="print-header">
        <h1 class="print-title">
          Meal Plan
        </h1>
        <span class="print-meta">
          {{ formatWeekHeaderRange(page.startDate, page.endDate) }}
        </span>
      </div>

      <div v-if="page.weekEntry?.meals.length" class="print-week-strip">
        <span class="print-week-strip-label">This week:</span>
        <span>{{ page.weekEntry.meals.map(formatEntryLabel).join(" · ") }}</span>
      </div>

      <table v-if="page.days.length" class="print-table">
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
            v-for="day in page.days"
            :key="day.date.toISOString()"
            class="print-day-row"
            :style="{ height: rowHeightPercent(page.days.length) }"
          >
            <td class="col-day">
              <div class="print-day-name">
                {{ formatWeekday(day.date) }}
              </div>
              <div class="print-day-date">
                {{ formatShortDate(day.date) }}
              </div>
              <div
                v-for="note in getCells(day).dayNotes"
                :key="note.id"
                class="print-day-note"
              >
                {{ stripDayNotePrefix(note.title) }}
              </div>
            </td>
            <td class="col-lunch">
              <div
                v-for="entry in getCells(day).lunch"
                :key="entry.id"
                class="print-entry"
              >
                <div class="print-entry-title">
                  {{ formatEntryLabel(entry) }}
                </div>
                <div v-if="!entry.recipe && entry.text && entry.title" class="print-entry-text">
                  {{ entry.text }}
                </div>
              </div>
            </td>
            <td class="col-dinner">
              <div
                v-for="entry in getCells(day).dinner"
                :key="entry.id"
                class="print-entry"
              >
                <div class="print-entry-title">
                  {{ formatEntryLabel(entry) }}
                </div>
                <div v-if="!entry.recipe && entry.text && entry.title" class="print-entry-text">
                  {{ entry.text }}
                </div>
              </div>
            </td>
            <td class="col-notes">
              <div
                v-for="entry in getCells(day).notes"
                :key="entry.id"
                class="print-entry"
              >
                <div class="print-entry-title">
                  {{ formatEntryLabel(entry) }}
                </div>
                <div v-if="!entry.recipe && entry.text && entry.title" class="print-entry-text">
                  {{ entry.text }}
                </div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  chunkArray,
  classifyDayMeals,
  formatWeekShoppingListName,
  groupPlansIntoWeeks,
  stripDayNotePrefix,
} from "~/composables/mealplan-table-helpers";
import type { DayCellMeals } from "~/composables/mealplan-table-helpers";
import type { MealsByDate } from "~/composables/use-group-mealplan";
import type { PlanEntryOut } from "~/lib/api/types/meal-plan";

interface Props {
  mealplans: MealsByDate[];
  firstDayOfWeek: number;
}

interface PrintPage {
  key: string;
  startDate: Date;
  endDate: Date;
  weekEntry: MealsByDate | null;
  days: MealsByDate[];
}

const MAX_DAYS_PER_PAGE = 7;

const props = defineProps<Props>();
const i18n = useI18n();

const activeLocale = computed(() =>
  typeof i18n.locale === "string" ? i18n.locale : i18n.locale?.value,
);

const printPages = computed<PrintPage[]>(() => {
  const weeks = groupPlansIntoWeeks(props.mealplans, props.firstDayOfWeek);
  const pages: PrintPage[] = [];

  for (const week of weeks) {
    if (week.days.length <= MAX_DAYS_PER_PAGE) {
      if (week.days.length > 0 || week.weekEntry?.meals.length) {
        pages.push({
          key: week.key,
          startDate: week.startDate,
          endDate: week.endDate,
          weekEntry: week.weekEntry,
          days: week.days,
        });
      }
      continue;
    }

    const dayChunks = chunkArray(week.days, MAX_DAYS_PER_PAGE);
    dayChunks.forEach((chunk, index) => {
      pages.push({
        key: `${week.key}_p${index}`,
        startDate: chunk[0]!.date,
        endDate: chunk[chunk.length - 1]!.date,
        weekEntry: index === 0 ? week.weekEntry : null,
        days: chunk,
      });
    });
  }

  return pages;
});

function getCells(day: MealsByDate): DayCellMeals {
  return classifyDayMeals(day.meals);
}

function formatWeekHeaderRange(start: Date, end: Date): string {
  return formatWeekShoppingListName(start, end, activeLocale.value).replace(/^Week of\s+/, "");
}

function formatWeekday(date: Date): string {
  return new Intl.DateTimeFormat(activeLocale.value, { weekday: "long" }).format(date);
}

function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat(activeLocale.value, { month: "short", day: "numeric" }).format(date);
}

function formatEntryLabel(entry: PlanEntryOut): string {
  if (entry.recipe) {
    const scale = entry.recipeScale ?? 1;
    if (scale !== 1) {
      const formattedScale = Number.isInteger(scale)
        ? String(scale)
        : Number(scale.toFixed(2)).toString();
      return `${entry.recipe.name} (${formattedScale}x)`;
    }
    return entry.recipe.name;
  }
  return entry.title || entry.text || "";
}

function rowHeightPercent(dayCount: number): string {
  if (dayCount <= 0) {
    return "auto";
  }
  return `${(100 / dayCount).toFixed(2)}%`;
}
</script>

<style>
@page mealplan-a4 {
  size: A4 portrait;
  margin: 12mm;
}

@media print {
  body,
  html {
    margin: 0 !important;
    background: #fff !important;
    color: #000 !important;
  }

  .mealplan-print-container {
    display: block !important;
    color: #000;
    background: #fff;
    font-family:
      system-ui,
      -apple-system,
      BlinkMacSystemFont,
      "Segoe UI",
      Roboto,
      sans-serif;
    padding: 0;
    width: 100%;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .v-main {
    display: block;
    padding: 0 !important;
    margin: 0 !important;
  }

  .v-main__wrap {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
  }
}
</style>

<style scoped>
.mealplan-print-container {
  display: none;
}

.mealplan-print-week {
  page: mealplan-a4;
  display: flex;
  flex-direction: column;
  height: 266mm;
  box-sizing: border-box;
  break-after: page;
}

.mealplan-print-week--compact {
  height: auto;
  break-after: auto;
  margin-bottom: 12px;
}

.mealplan-print-week:last-child {
  break-after: auto;
}

.print-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 1.5px solid #000;
  padding-bottom: 4px;
  margin-bottom: 8px;
}

.print-title {
  font-size: 17px;
  font-weight: 700;
  margin: 0;
}

.print-meta {
  font-size: 12px;
  color: #333;
}

.print-week-strip {
  font-size: 11px;
  border: 1px solid #666;
  padding: 4px 8px;
  margin-bottom: 8px;
  background-color: #f6f6f6;
}

.print-week-strip-label {
  font-weight: 700;
  margin-right: 6px;
}

.print-table {
  width: 100%;
  flex: 1;
  height: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 12px;
  line-height: 1.35;
}

.print-table th {
  border: 1px solid #222;
  background-color: #f2f2f2;
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  padding: 5px 6px;
}

.print-table td {
  border: 1px solid #222;
  padding: 6px 8px;
  vertical-align: top;
  word-wrap: break-word;
  overflow-wrap: break-word;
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

.print-day-name {
  font-weight: 700;
  font-size: 12px;
}

.print-day-date {
  font-size: 10.5px;
  color: #444;
  margin-bottom: 4px;
}

.print-day-note {
  font-size: 11px;
  color: #111;
  margin-top: 3px;
}

.print-entry {
  margin-bottom: 4px;
}

.print-entry:last-child {
  margin-bottom: 0;
}

.print-entry-title {
  font-weight: 500;
}

.print-entry-text {
  font-size: 10.5px;
  color: #333;
}
</style>
