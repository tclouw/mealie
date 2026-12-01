import { differenceInCalendarDays, format } from "date-fns";
import { getWeekRange } from "./use-group-mealplan";
import type { MealsByDate } from "./use-group-mealplan";
import type {
  ShoppingListAddRecipeParamsBulk,
  ShoppingListItemOut,
  ShoppingListSummary,
} from "~/lib/api/types/household";
import type { PlanEntryOut, PlanEntryType, PlanEntryUpdate } from "~/lib/api/types/meal-plan";

export const DAY_NOTE_PREFIX = "📌 ";
export const WEEK_START_EXTRA_KEY = "mealplanWeekStart";
export const WEEK_END_EXTRA_KEY = "mealplanWeekEnd";

export type TableColumn = "dayNote" | "lunch" | "dinner" | "notes";

export interface DayCellMeals {
  dayNotes: PlanEntryOut[];
  lunch: PlanEntryOut[];
  dinner: PlanEntryOut[];
  notes: PlanEntryOut[];
}

export interface TableWeekGroup {
  key: string;
  startDate: Date;
  endDate: Date;
  weekStartIso: string;
  weekEndIso: string;
  weekEntry: MealsByDate | null;
  days: MealsByDate[];
  allMeals: PlanEntryOut[];
}

export function isDayNote(entry: Pick<PlanEntryOut, "recipeId" | "recipe" | "title">): boolean {
  if (entry.recipeId || entry.recipe) {
    return false;
  }
  return typeof entry.title === "string" && entry.title.startsWith(DAY_NOTE_PREFIX);
}

const LEADING_PIN_RE = /^(?:📌\s*)+/;

export function stripDayNotePrefix(title: string): string {
  if (!title) {
    return "";
  }
  return title.trim().replace(LEADING_PIN_RE, "").trim();
}

export function formatDayNoteTitle(text: string): string {
  const stripped = stripDayNotePrefix(text);
  if (!stripped) {
    return "";
  }
  return `${DAY_NOTE_PREFIX}${stripped}`;
}

export function classifyDayMeals(meals: PlanEntryOut[]): DayCellMeals {
  const result: DayCellMeals = {
    dayNotes: [],
    lunch: [],
    dinner: [],
    notes: [],
  };

  for (const entry of meals) {
    if (isDayNote(entry)) {
      result.dayNotes.push(entry);
    }
    else if (entry.entryType === "lunch") {
      result.lunch.push(entry);
    }
    else if (entry.entryType === "dinner") {
      result.dinner.push(entry);
    }
    else {
      result.notes.push(entry);
    }
  }

  return result;
}

export function groupPlansIntoWeeks(plans: MealsByDate[], firstDayOfWeek: number): TableWeekGroup[] {
  if (!plans.length) {
    return [];
  }

  const hasWeekEntries = plans.some(plan => Boolean(plan.endDate));
  if (!hasWeekEntries) {
    const sortedDays = [...plans].sort((a, b) => a.date.getTime() - b.date.getTime());
    const startDate = sortedDays[0]!.date;
    const endDate = sortedDays[sortedDays.length - 1]!.date;
    const weekStartIso = format(startDate, "yyyy-MM-dd");
    const weekEndIso = format(endDate, "yyyy-MM-dd");
    return [
      {
        key: `${weekStartIso}_${weekEndIso}`,
        startDate,
        endDate,
        weekStartIso,
        weekEndIso,
        weekEntry: null,
        days: sortedDays,
        allMeals: sortedDays.flatMap(day => day.meals),
      },
    ];
  }

  const weekMap = new Map<string, TableWeekGroup>();
  const ensureWeek = (startDate: Date, endDate: Date): TableWeekGroup => {
    const weekStartIso = format(startDate, "yyyy-MM-dd");
    const weekEndIso = format(endDate, "yyyy-MM-dd");
    const key = `${weekStartIso}_${weekEndIso}`;
    if (!weekMap.has(key)) {
      weekMap.set(key, {
        key,
        startDate,
        endDate,
        weekStartIso,
        weekEndIso,
        weekEntry: null,
        days: [],
        allMeals: [],
      });
    }
    return weekMap.get(key)!;
  };

  for (const plan of plans) {
    if (plan.endDate) {
      const group = ensureWeek(plan.date, plan.endDate);
      group.weekEntry = plan;
    }
    else {
      const { start, end } = getWeekRange(plan.date, firstDayOfWeek);
      const group = ensureWeek(start, end);
      group.days.push(plan);
    }
  }

  return [...weekMap.values()]
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
    .map((group) => {
      const days = [...group.days].sort((a, b) => a.date.getTime() - b.date.getTime());
      const allMeals = [
        ...(group.weekEntry?.meals ?? []),
        ...days.flatMap(day => day.meals),
      ];
      return { ...group, days, allMeals };
    });
}

export function canDropEntryInColumn(entry: Pick<PlanEntryOut, "recipeId" | "recipe">, targetColumn: TableColumn): boolean {
  if (targetColumn === "dayNote") {
    return !entry.recipeId && !entry.recipe;
  }
  return true;
}

function targetEntryTypeForColumn(column: TableColumn): PlanEntryType {
  if (column === "lunch") {
    return "lunch";
  }
  if (column === "dinner") {
    return "dinner";
  }
  return "snack";
}

export function buildCrossColumnUpdatePayload(
  entry: PlanEntryOut,
  targetDate: Date,
  targetColumn: TableColumn,
): PlanEntryUpdate {
  const isRecipe = Boolean(entry.recipeId || entry.recipe);
  const entryType = targetEntryTypeForColumn(targetColumn);
  let title = entry.title ?? "";
  let text = entry.text ?? "";

  if (!isRecipe) {
    if (targetColumn === "dayNote") {
      const cleanTitle = stripDayNotePrefix(title);
      const cleanText = text.trim();
      const combined = cleanTitle && cleanText
        ? `${cleanTitle} — ${cleanText}`
        : (cleanTitle || cleanText);
      title = formatDayNoteTitle(combined);
      text = "";
    }
    else if (isDayNote(entry)) {
      title = stripDayNotePrefix(title);
    }
  }

  return {
    id: entry.id,
    groupId: entry.groupId,
    userId: entry.userId,
    date: format(targetDate, "yyyy-MM-dd"),
    endDate: null,
    entryType,
    title: isRecipe ? "" : title,
    text: isRecipe ? "" : text,
    recipeId: isRecipe ? (entry.recipeId ?? entry.recipe?.id ?? null) : null,
    recipeScale: isRecipe ? (entry.recipeScale ?? 1) : 1,
  };
}

export function consolidateWeekRecipes(meals: PlanEntryOut[]): ShoppingListAddRecipeParamsBulk[] {
  const scalesByRecipeId = new Map<string, number>();

  for (const entry of meals) {
    const recipeId = entry.recipeId ?? entry.recipe?.id ?? null;
    if (!recipeId) {
      continue;
    }
    const scale = entry.recipeScale ?? 1;
    scalesByRecipeId.set(recipeId, (scalesByRecipeId.get(recipeId) ?? 0) + scale);
  }

  return [...scalesByRecipeId.entries()].map(([recipeId, recipeIncrementQuantity]) => ({
    recipeId,
    recipeIncrementQuantity,
  }));
}

export function formatWeekShoppingListName(start: Date, end: Date, locale?: string): string {
  const sameYear = start.getFullYear() === end.getFullYear();
  const startStr = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(start);
  const endStr = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(end);

  const rangeStr = `${startStr} – ${endStr}`;
  return differenceInCalendarDays(end, start) === 6 ? `Week of ${rangeStr}` : rangeStr;
}

export function findLinkedShoppingList(
  lists: ShoppingListSummary[],
  weekStartIso: string,
  weekEndIso: string,
): ShoppingListSummary | null {
  return (
    lists.find(
      list =>
        list.extras?.[WEEK_START_EXTRA_KEY] === weekStartIso
        && list.extras?.[WEEK_END_EXTRA_KEY] === weekEndIso,
    ) ?? null
  );
}

export function splitShoppingListItemsForRewrite(items: ShoppingListItemOut[]): {
  recipeItems: ShoppingListItemOut[];
  manualItems: ShoppingListItemOut[];
} {
  const recipeItems: ShoppingListItemOut[] = [];
  const manualItems: ShoppingListItemOut[] = [];

  for (const item of items) {
    if (item.recipeReferences && item.recipeReferences.length > 0) {
      recipeItems.push(item);
    }
    else {
      manualItems.push(item);
    }
  }

  return { recipeItems, manualItems };
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (!items.length || size <= 0) {
    return [];
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
