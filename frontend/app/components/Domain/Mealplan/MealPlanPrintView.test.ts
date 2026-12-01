import { mount } from "@vue/test-utils";
import { describe, expect, test, vi } from "vitest";
import MealPlanPrintView from "./MealPlanPrintView.vue";
import { DAY_NOTE_PREFIX } from "~/composables/mealplan-table-helpers";
import type { MealsByDate } from "~/composables/use-group-mealplan";
import { makePlanEntry, makeRecipeSummary } from "~/tests/factories";

vi.mock("~/composables/api", () => ({
  useUserApi: () => ({}),
}));

describe("MealPlanPrintView", () => {
  test("renders one print page per week with 4 columns, stripped day notes, scaled recipes, and notes", () => {
    const pasta = makeRecipeSummary({ id: "r1", name: "Penne Pasta" });
    const curry = makeRecipeSummary({ id: "r2", name: "Butter Chicken" });

    const w1Start = new Date(2026, 10, 30);
    const w1End = new Date(2026, 11, 6);
    const w2Start = new Date(2026, 11, 7);
    const w2End = new Date(2026, 11, 13);

    const mealplans: MealsByDate[] = [
      {
        date: w1Start,
        endDate: w1End,
        meals: [makePlanEntry({ id: 99, date: "2026-11-30", endDate: "2026-12-06", title: "Bake bread", recipeId: null })],
      },
      {
        date: w1Start,
        meals: [
          makePlanEntry({ id: 1, date: "2026-11-30", entryType: "snack", title: `${DAY_NOTE_PREFIX}Swim practice`, recipeId: null }),
          makePlanEntry({ id: 2, date: "2026-11-30", entryType: "lunch", recipeId: "r1", recipe: pasta, recipeScale: 2 }),
          makePlanEntry({ id: 3, date: "2026-11-30", entryType: "dinner", recipeId: "r2", recipe: curry, recipeScale: 1 }),
          makePlanEntry({ id: 4, date: "2026-11-30", entryType: "dessert", title: "Piesangbrood", text: "Extra ripe", recipeId: null }),
        ],
      },
      {
        date: w2Start,
        endDate: w2End,
        meals: [],
      },
      {
        date: w2Start,
        meals: [],
      },
    ];

    const wrapper = mount(MealPlanPrintView, {
      props: {
        mealplans,
        firstDayOfWeek: 1,
      },
    });

    const pages = wrapper.findAll(".mealplan-print-week");
    expect(pages).toHaveLength(2);

    const headers = pages[0]!.findAll("thead th").map(th => th.text().trim());
    expect(headers).toEqual(["Day", "Lunch", "Dinner", "Notes"]);

    // Week 1 has whole-week unassigned strip; Week 2 does not
    expect(pages[0]!.find(".print-week-strip").exists()).toBe(true);
    expect(pages[0]!.find(".print-week-strip").text()).toContain("Bake bread");
    expect(pages[1]!.find(".print-week-strip").exists()).toBe(false);

    const firstRowCells = pages[0]!.findAll("tbody tr")[0]!.findAll("td");
    expect(firstRowCells[0]!.text()).toContain("Swim practice");
    expect(firstRowCells[0]!.text()).not.toContain(DAY_NOTE_PREFIX);
    expect(firstRowCells[1]!.text()).toContain("Penne Pasta (2x)");
    expect(firstRowCells[2]!.text()).toContain("Butter Chicken");
    expect(firstRowCells[2]!.text()).not.toContain("(1x)");
    expect(firstRowCells[3]!.text()).toContain("Piesangbrood");
    expect(firstRowCells[3]!.text()).toContain("Extra ripe");
  });

  test("does not duplicate text for title-less notes, skips table for 0-day orphaned week, and chunks >7 days per page", () => {
    const days10: MealsByDate[] = Array.from({ length: 10 }, (_, i) => ({
      date: new Date(2026, 11, 1 + i),
      meals: i === 0
        ? [makePlanEntry({ id: 1, date: "2026-12-01", entryType: "snack", title: "", text: "Only body text", recipeId: null })]
        : [],
    }));

    const wrapper10 = mount(MealPlanPrintView, {
      props: { mealplans: days10, firstDayOfWeek: 1 },
    });

    const pages = wrapper10.findAll(".mealplan-print-week");
    expect(pages).toHaveLength(2);
    expect(pages[0]!.findAll("tbody tr")).toHaveLength(7);
    expect(pages[1]!.findAll("tbody tr")).toHaveLength(3);

    const notesCellText = pages[0]!.findAll("tbody tr")[0]!.findAll("td")[3]!.text();
    expect(notesCellText.match(/Only body text/g)).toHaveLength(1);

    // Orphaned week entry with 0 days renders strip only (no empty table)
    const orphanedWrapper = mount(MealPlanPrintView, {
      props: {
        mealplans: [
          {
            date: new Date(2026, 10, 29),
            endDate: new Date(2026, 11, 5),
            meals: [makePlanEntry({ id: 77, date: "2026-11-29", endDate: "2026-12-05", title: "Orphan Soup", recipeId: null })],
          },
        ],
        firstDayOfWeek: 1,
      },
    });
    expect(orphanedWrapper.find(".print-week-strip").text()).toContain("Orphan Soup");
    expect(orphanedWrapper.find("table").exists()).toBe(false);
  });
});
