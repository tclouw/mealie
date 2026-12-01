import { describe, expect, test, vi } from "vitest";
import {
  DAY_NOTE_PREFIX,
  WEEK_END_EXTRA_KEY,
  WEEK_START_EXTRA_KEY,
  buildCrossColumnUpdatePayload,
  canDropEntryInColumn,
  chunkArray,
  classifyDayMeals,
  consolidateWeekRecipes,
  findLinkedShoppingList,
  formatDayNoteTitle,
  formatWeekShoppingListName,
  groupPlansIntoWeeks,
  isDayNote,
  splitShoppingListItemsForRewrite,
  stripDayNotePrefix,
} from "../mealplan-table-helpers";
import type { MealsByDate } from "../use-group-mealplan";
import type { PlanEntryOut } from "~/lib/api/types/meal-plan";
import {
  makePlanEntry,
  makeRecipeSummary,
  makeShoppingList,
  makeShoppingListItem,
} from "~/tests/factories";

vi.mock("~/composables/api", () => ({
  useUserApi: () => ({}),
}));

function meal(id: number, overrides: Partial<PlanEntryOut> = {}): PlanEntryOut {
  return makePlanEntry({
    id,
    date: "2026-12-01",
    entryType: "lunch",
    ...overrides,
  });
}

describe("day note prefix helpers", () => {
  test("identifies note entries starting with the day-note prefix", () => {
    expect(isDayNote(meal(1, { recipeId: null, recipe: null, title: `${DAY_NOTE_PREFIX}Swim practice` }))).toBe(true);
    expect(isDayNote(meal(2, { recipeId: null, recipe: null, title: "Banana bread" }))).toBe(false);
  });

  test("never classifies a recipe entry as a day note even if its title or recipe name has the prefix", () => {
    const recipe = makeRecipeSummary({ id: "r1", name: `${DAY_NOTE_PREFIX}Pinned Dish` });
    expect(isDayNote(meal(1, { recipeId: "r1", recipe, title: `${DAY_NOTE_PREFIX}Pinned Dish` }))).toBe(false);
    expect(isDayNote(meal(2, { recipeId: "r1", recipe: null, title: `${DAY_NOTE_PREFIX}Pinned Dish` }))).toBe(false);
  });

  test("formats day-note titles with trimmed whitespace and strips repeated or bare pin prefixes", () => {
    expect(formatDayNoteTitle("  Swim practice  ")).toBe(`${DAY_NOTE_PREFIX}Swim practice`);
    expect(formatDayNoteTitle(`${DAY_NOTE_PREFIX}Already prefixed`)).toBe(`${DAY_NOTE_PREFIX}Already prefixed`);
    expect(formatDayNoteTitle(`  ${DAY_NOTE_PREFIX}  Nested spaces  `)).toBe(`${DAY_NOTE_PREFIX}Nested spaces`);
    expect(formatDayNoteTitle("📌 📌 Double pin")).toBe(`${DAY_NOTE_PREFIX}Double pin`);
    expect(formatDayNoteTitle("📌")).toBe("");
    expect(formatDayNoteTitle("📌   📌  ")).toBe("");
  });

  test("strips single and repeated day-note prefixes cleanly", () => {
    expect(stripDayNotePrefix(`${DAY_NOTE_PREFIX}Swim practice`)).toBe("Swim practice");
    expect(stripDayNotePrefix("📌 📌 Double pin")).toBe("Double pin");
    expect(stripDayNotePrefix("📌")).toBe("");
    expect(stripDayNotePrefix("No prefix")).toBe("No prefix");
  });
});

describe("classifyDayMeals", () => {
  test("routes every entry into its table column while preserving relative order", () => {
    const dayNote = meal(1, { entryType: "snack", title: `${DAY_NOTE_PREFIX}Soccer practice`, recipeId: null });
    const lunch1 = meal(2, { entryType: "lunch", title: "Chicken Schnitzel" });
    const dinner1 = meal(3, { entryType: "dinner", title: "Butter Chicken" });
    const side1 = meal(4, { entryType: "side", title: "Rice" });
    const snack1 = meal(5, { entryType: "snack", title: "Piesangbrood" });
    const dessert1 = meal(6, { entryType: "dessert", title: "Ice Cream" });
    const drink1 = meal(7, { entryType: "drink", title: "Smoothie" });
    const breakfast1 = meal(8, { entryType: "breakfast", title: "Oats" });
    const lunch2 = meal(9, { entryType: "lunch", title: "Salad" });

    const classified = classifyDayMeals([
      dayNote,
      lunch1,
      dinner1,
      side1,
      snack1,
      dessert1,
      drink1,
      breakfast1,
      lunch2,
    ]);

    expect(classified.dayNotes).toEqual([dayNote]);
    expect(classified.lunch).toEqual([lunch1, lunch2]);
    expect(classified.dinner).toEqual([dinner1]);
    expect(classified.notes).toEqual([side1, snack1, dessert1, drink1, breakfast1]);
  });
});

describe("groupPlansIntoWeeks", () => {
  test("groups multi-week plans with whole-week entries into separate sorted weeks", () => {
    // Week 1: Mon Nov 30 - Sun Dec 6, 2026; Week 2: Mon Dec 7 - Sun Dec 13, 2026
    const w1Start = new Date(2026, 10, 30);
    const w1End = new Date(2026, 11, 6);
    const w2Start = new Date(2026, 11, 7);
    const w2End = new Date(2026, 11, 13);

    const w1WholeMeal = meal(10, { date: "2026-11-30", endDate: "2026-12-06", entryType: "dinner" });
    const w1MonMeal = meal(11, { date: "2026-11-30", entryType: "lunch" });
    const w2MonMeal = meal(12, { date: "2026-12-07", entryType: "dinner" });

    const plans: MealsByDate[] = [
      { date: w1Start, endDate: w1End, meals: [w1WholeMeal] },
      { date: w1Start, meals: [w1MonMeal] },
      { date: new Date(2026, 11, 1), meals: [] },
      { date: w2Start, endDate: w2End, meals: [] },
      { date: w2Start, meals: [w2MonMeal] },
    ];

    const groups = groupPlansIntoWeeks(plans, 1);

    expect(groups).toHaveLength(2);
    expect(groups[0].weekStartIso).toBe("2026-11-30");
    expect(groups[0].weekEndIso).toBe("2026-12-06");
    expect(groups[0].weekEntry?.meals).toEqual([w1WholeMeal]);
    expect(groups[0].days).toHaveLength(2);
    expect(groups[0].allMeals).toEqual([w1WholeMeal, w1MonMeal]);

    expect(groups[1].weekStartIso).toBe("2026-12-07");
    expect(groups[1].weekEndIso).toBe("2026-12-13");
    expect(groups[1].weekEntry?.meals).toEqual([]);
    expect(groups[1].days).toHaveLength(1);
    expect(groups[1].allMeals).toEqual([w2MonMeal]);
  });

  test("groups arbitrary Days-mode plans without week entries into one table group", () => {
    const day1 = new Date(2026, 11, 2);
    const day2 = new Date(2026, 11, 3);
    const day3 = new Date(2026, 11, 4);
    const m1 = meal(1, { date: "2026-12-02" });

    const groups = groupPlansIntoWeeks(
      [
        { date: day1, meals: [m1] },
        { date: day2, meals: [] },
        { date: day3, meals: [] },
      ],
      1,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0].weekStartIso).toBe("2026-12-02");
    expect(groups[0].weekEndIso).toBe("2026-12-04");
    expect(groups[0].weekEntry).toBeNull();
    expect(groups[0].days).toHaveLength(3);
    expect(groups[0].allMeals).toEqual([m1]);
  });
});

describe("cross-column drag helpers", () => {
  test("rejects dropping recipe entries into the dayNote column", () => {
    const recipeEntry = meal(1, { recipeId: "r1", recipe: makeRecipeSummary({ id: "r1" }) });
    const noteEntry = meal(2, { recipeId: null, recipe: null, title: "Leftovers" });

    expect(canDropEntryInColumn(recipeEntry, "dayNote")).toBe(false);
    expect(canDropEntryInColumn(recipeEntry, "lunch")).toBe(true);
    expect(canDropEntryInColumn(recipeEntry, "dinner")).toBe(true);
    expect(canDropEntryInColumn(recipeEntry, "notes")).toBe(true);
    expect(canDropEntryInColumn(noteEntry, "dayNote")).toBe(true);
  });

  test("builds update payload adding prefix and clearing hidden text when moving a note into dayNote", () => {
    const noteWithBody = meal(1, {
      date: "2026-12-01",
      entryType: "lunch",
      title: "Swim practice",
      text: "Bring goggles",
      recipeId: null,
    });

    const payload = buildCrossColumnUpdatePayload(noteWithBody, new Date(2026, 11, 3), "dayNote");

    expect(payload.date).toBe("2026-12-03");
    expect(payload.endDate).toBeNull();
    expect(payload.entryType).toBe("snack");
    expect(payload.title).toBe(`${DAY_NOTE_PREFIX}Swim practice — Bring goggles`);
    expect(payload.text).toBe("");

    const textOnlyNote = meal(2, {
      date: "2026-12-01",
      entryType: "snack",
      title: "",
      text: "Weekend trip",
      recipeId: null,
    });
    const promoted = buildCrossColumnUpdatePayload(textOnlyNote, new Date(2026, 11, 3), "dayNote");
    expect(promoted.title).toBe(`${DAY_NOTE_PREFIX}Weekend trip`);
    expect(promoted.text).toBe("");
  });

  test("builds update payload stripping prefix when moving a day note out to notes or dinner", () => {
    const dayNote = meal(2, {
      date: "2026-12-01",
      entryType: "snack",
      title: `${DAY_NOTE_PREFIX}Piesangbrood`,
      text: "",
      recipeId: null,
    });

    const toNotes = buildCrossColumnUpdatePayload(dayNote, new Date(2026, 11, 2), "notes");
    expect(toNotes.entryType).toBe("snack");
    expect(toNotes.title).toBe("Piesangbrood");
    expect(toNotes.date).toBe("2026-12-02");

    const toDinner = buildCrossColumnUpdatePayload(dayNote, new Date(2026, 11, 4), "dinner");
    expect(toDinner.entryType).toBe("dinner");
    expect(toDinner.title).toBe("Piesangbrood");
  });

  test("preserves recipeId and scale when dragging a recipe across lunch and dinner", () => {
    const recipeMeal = meal(3, {
      date: "2026-12-01",
      entryType: "lunch",
      recipeId: "r-pasta",
      recipeScale: 2,
      recipe: makeRecipeSummary({ id: "r-pasta", name: "Penne Pasta" }),
    });

    const payload = buildCrossColumnUpdatePayload(recipeMeal, new Date(2026, 11, 5), "dinner");

    expect(payload.date).toBe("2026-12-05");
    expect(payload.endDate).toBeNull();
    expect(payload.entryType).toBe("dinner");
    expect(payload.recipeId).toBe("r-pasta");
    expect(payload.recipeScale).toBe(2);
  });
});

describe("shopping list helpers", () => {
  test("consolidates week recipes by summing scales per recipeId and skipping notes", () => {
    const pasta = makeRecipeSummary({ id: "r-pasta", name: "Penne Pasta" });
    const curry = makeRecipeSummary({ id: "r-curry", name: "Butter Chicken" });

    const result = consolidateWeekRecipes([
      meal(1, { recipeId: "r-pasta", recipe: pasta, recipeScale: 2 }),
      meal(2, { recipeId: null, recipe: null, title: `${DAY_NOTE_PREFIX}Swim practice` }),
      meal(3, { recipeId: "r-curry", recipe: curry, recipeScale: undefined as unknown as number }),
      meal(4, { recipeId: "r-pasta", recipe: pasta, recipeScale: 1 }),
    ]);

    expect(result).toEqual([
      { recipeId: "r-pasta", recipeIncrementQuantity: 3 },
      { recipeId: "r-curry", recipeIncrementQuantity: 1 },
    ]);
  });

  test("formats week shopping list name in same year, across years, and omits Week of for non-7-day ranges", () => {
    expect(formatWeekShoppingListName(new Date(2026, 11, 1), new Date(2026, 11, 7), "en-US"))
      .toBe("Week of Dec 1 – Dec 7, 2026");
    expect(formatWeekShoppingListName(new Date(2026, 11, 28), new Date(2027, 0, 3), "en-US"))
      .toBe("Week of Dec 28, 2026 – Jan 3, 2027");
    expect(formatWeekShoppingListName(new Date(2026, 11, 2), new Date(2026, 11, 4), "en-US"))
      .toBe("Dec 2 – Dec 4, 2026");
  });

  test("finds linked shopping list by extras even after user renames the list", () => {
    const renamed = makeShoppingList({
      id: "list-1",
      name: "My Custom Groceries",
      extras: {
        [WEEK_START_EXTRA_KEY]: "2026-12-01",
        [WEEK_END_EXTRA_KEY]: "2026-12-07",
      },
    });
    const other = makeShoppingList({ id: "list-2", name: "Week of Dec 1 – Dec 7, 2026", extras: null });

    expect(findLinkedShoppingList([other, renamed], "2026-12-01", "2026-12-07")).toEqual(renamed);
    expect(findLinkedShoppingList([other], "2026-12-01", "2026-12-07")).toBeNull();
  });

  test("splits shopping list items into recipe-sourced and manual items", () => {
    const recipeItem = makeShoppingListItem({
      id: "i1",
      recipeReferences: [{ id: "ref1", shoppingListItemId: "i1", recipeId: "r1", recipeQuantity: 1, recipeScale: 1 }],
    });
    const manualItem = makeShoppingListItem({ id: "i2", note: "Toilet paper", recipeReferences: [] });

    const { recipeItems, manualItems } = splitShoppingListItemsForRewrite([recipeItem, manualItem]);

    expect(recipeItems).toEqual([recipeItem]);
    expect(manualItems).toEqual([manualItem]);
  });

  test("chunks arrays by requested batch size", () => {
    const ids = Array.from({ length: 120 }, (_, i) => i);
    const chunks = chunkArray(ids, 50);
    expect(chunks.map(c => c.length)).toEqual([50, 50, 20]);
    expect(chunkArray([], 50)).toEqual([]);
  });
});
