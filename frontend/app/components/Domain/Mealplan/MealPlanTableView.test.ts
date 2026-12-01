import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { nextTick, ref } from "vue";
import MealPlanTableView from "./MealPlanTableView.vue";
import {
  DAY_NOTE_PREFIX,
  WEEK_END_EXTRA_KEY,
  WEEK_START_EXTRA_KEY,
} from "~/composables/mealplan-table-helpers";
import type { MealsByDate, useMealplans } from "~/composables/use-group-mealplan";
import type { ShoppingListSummary } from "~/lib/api/types/household";
import { makePlanEntry, makeRecipeSummary, makeShoppingList } from "~/tests/factories";

const {
  mockRefreshShoppingLists,
  mockCreateWeekShoppingList,
  mockUpdateWeekShoppingList,
  mockLinkedLists,
  mockLoadingLists,
  mockSetRandom,
  mockApiUpdateOne,
} = vi.hoisted(() => ({
  mockRefreshShoppingLists: vi.fn(),
  mockCreateWeekShoppingList: vi.fn(),
  mockUpdateWeekShoppingList: vi.fn(),
  mockLinkedLists: { current: [] as ShoppingListSummary[] },
  mockLoadingLists: { current: false },
  mockSetRandom: vi.fn(),
  mockApiUpdateOne: vi.fn(),
}));

vi.mock("~/composables/api", () => ({
  useUserApi: () => ({
    mealplans: { setRandom: mockSetRandom, updateOne: mockApiUpdateOne },
    shopping: { lists: { getAll: vi.fn().mockResolvedValue({ data: { items: [] } }) } },
  }),
}));

vi.mock("~/composables/use-mealie-auth", () => ({
  useMealieAuth: () => ({
    user: ref({ groupSlug: "home" }),
  }),
}));

vi.mock("~/composables/use-mealplan-week-shopping-list", () => ({
  useMealplanWeekShoppingList: () => ({
    shoppingLists: ref(mockLinkedLists.current),
    loading: ref(mockLoadingLists.current),
    syncingWeekKey: ref(null),
    refreshShoppingLists: mockRefreshShoppingLists,
    getLinkedList: (week: { weekStartIso: string; weekEndIso: string }) =>
      mockLinkedLists.current.find(
        list =>
          list.extras?.[WEEK_START_EXTRA_KEY] === week.weekStartIso
          && list.extras?.[WEEK_END_EXTRA_KEY] === week.weekEndIso,
      ) ?? null,
    createWeekShoppingList: mockCreateWeekShoppingList,
    updateWeekShoppingList: mockUpdateWeekShoppingList,
  }),
}));

vi.mock("vue-draggable-plus", () => ({
  VueDraggable: {
    props: ["modelValue"],
    template: `<div class="draggable-stub"><slot /></div>`,
  },
}));

const stubs = {
  "GroupMealPlanEntryDialog": {
    props: ["modelValue", "entry", "date", "defaultEntryType", "defaultEntryMode"],
    template: `<div data-test="entry-dialog" :data-open="String(modelValue)" :data-type="defaultEntryType" :data-mode="defaultEntryMode" />`,
  },
  "RecipeDialogAddToShoppingList": { template: "<div data-test='day-shopping-list-dialog' />" },
  "BaseDialog": {
    props: ["modelValue", "title"],
    emits: ["update:modelValue", "submit"],
    template: `<div v-if="modelValue" data-test="confirm-dialog" :data-title="title"><slot /><button data-test="confirm-submit" @click="$emit('submit')">Confirm</button></div>`,
  },
  "BaseButtonGroup": { template: "<div />" },
  "NuxtLink": {
    props: ["to"],
    template: `<a :href="to"><slot /></a>`,
  },
  "v-card": { template: "<div class='v-card'><slot /></div>" },
  "v-card-text": { template: "<div><slot /></div>" },
  "v-btn": {
    props: ["disabled", "to"],
    emits: ["click"],
    template: `<button :disabled="disabled" :data-to="to" @click="$emit('click')"><slot /></button>`,
  },
  "v-chip": { template: "<span class='v-chip'><slot /></span>" },
  "v-icon": { template: "<span />" },
  "v-tooltip": { template: "<span><slot name='activator' :props='{}' /><slot /></span>" },
  "v-menu": { template: "<span><slot name='activator' :props='{}' /><slot /></span>" },
  "v-list": { template: "<div><slot /></div>" },
  "v-list-item": { template: "<div><slot /></div>" },
  "v-list-item-title": { template: "<span><slot /></span>" },
  "v-divider": { template: "<hr />" },
};

function createActions(): ReturnType<typeof useMealplans>["actions"] {
  return {
    getAll: vi.fn() as unknown as ReturnType<typeof useMealplans>["actions"]["getAll"],
    refreshAll: vi.fn(),
    createOne: vi.fn(),
    updateOne: vi.fn(),
    reorder: vi.fn(),
    deleteOne: vi.fn(),
    setType: vi.fn(),
  };
}

function mountTable(mealplans: MealsByDate[], actions = createActions()) {
  return mount(MealPlanTableView, {
    props: {
      mealplans,
      actions,
      firstDayOfWeek: 1,
    },
    global: {
      mocks: {
        $vuetify: { display: { smAndUp: true } },
        $globals: {
          icons: {
            cartCheck: "cart",
            refresh: "refresh",
            externalLink: "ext",
            createAlt: "plus",
            edit: "edit",
            delete: "del",
            close: "close",
            dotsVertical: "dots",
            potSteam: "pot",
            bowlMixOutline: "bowl",
            diceMultiple: "dice",
            arrowUpDown: "drag",
            check: "check",
          },
        },
      },
      stubs,
    },
  });
}

describe("MealPlanTableView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLinkedLists.current = [];
  });

  test("renders 4 columns, routes entries properly, creates inline day note, and pre-fills entry dialog per cell", async () => {
    const actions = createActions();
    const pasta = makeRecipeSummary({ id: "r1", name: "Penne Pasta", slug: "penne-pasta" });
    const wStart = new Date(2026, 10, 30);
    const wEnd = new Date(2026, 11, 6);

    const wrapper = mountTable(
      [
        { date: wStart, endDate: wEnd, meals: [] },
        {
          date: wStart,
          meals: [
            makePlanEntry({ id: 1, date: "2026-11-30", entryType: "snack", title: `${DAY_NOTE_PREFIX}Soccer practice`, recipeId: null }),
            makePlanEntry({ id: 2, date: "2026-11-30", entryType: "lunch", recipeId: "r1", recipe: pasta, recipeScale: 2 }),
            makePlanEntry({ id: 3, date: "2026-11-30", entryType: "dinner", title: "Takeaways", recipeId: null }),
            makePlanEntry({ id: 4, date: "2026-11-30", entryType: "dessert", title: "Piesangbrood", recipeId: null }),
          ],
        },
      ],
      actions,
    );

    const headers = wrapper.findAll("thead th").map(th => th.text().trim());
    expect(headers).toEqual(["Day", "Lunch", "Dinner", "Notes"]);

    // Day note stripped, recipe link + 2x scale rendered, dessert placed in Notes
    expect(wrapper.text()).toContain("Soccer practice");
    expect(wrapper.text()).not.toContain(DAY_NOTE_PREFIX);
    expect(wrapper.find("a[href='/g/home/r/penne-pasta']").exists()).toBe(true);
    expect(wrapper.text()).toContain("2x");
    expect(wrapper.text()).toContain("Piesangbrood");

    // Inline day note creation
    await wrapper.get("[data-test='add-day-note-2026-11-30']").trigger("click");
    const dayInput = wrapper.get("[data-test='day-note-input-2026-11-30']");
    await dayInput.setValue("Swim practice");
    await dayInput.trigger("keyup.enter");

    expect(actions.createOne).toHaveBeenCalledWith({
      date: "2026-11-30",
      endDate: null,
      entryType: "snack",
      title: `${DAY_NOTE_PREFIX}Swim practice`,
      text: "",
      recipeId: null,
      recipeScale: 1,
    });

    // Clicking '+' in Lunch opens dialog with lunch + recipe
    await wrapper.get("[data-test='add-cell-2026-11-30-lunch']").trigger("click");
    await nextTick();
    expect(wrapper.get("[data-test='entry-dialog']").attributes("data-open")).toBe("true");
    expect(wrapper.get("[data-test='entry-dialog']").attributes("data-type")).toBe("lunch");
    expect(wrapper.get("[data-test='entry-dialog']").attributes("data-mode")).toBe("recipe");

    // Clicking '+' in Notes opens dialog with snack + note
    await wrapper.get("[data-test='add-cell-2026-11-30-notes']").trigger("click");
    await nextTick();
    expect(wrapper.get("[data-test='entry-dialog']").attributes("data-type")).toBe("snack");
    expect(wrapper.get("[data-test='entry-dialog']").attributes("data-mode")).toBe("note");
  });

  test("disables Create Shopping List when week has 0 recipes and enables it when recipes exist", async () => {
    const wStart = new Date(2026, 10, 30);
    const wEnd = new Date(2026, 11, 6);

    const emptyWrapper = mountTable([
      { date: wStart, endDate: wEnd, meals: [] },
      { date: wStart, meals: [makePlanEntry({ id: 1, date: "2026-11-30", title: "Leftovers", recipeId: null })] },
    ]);

    const createBtnEmpty = emptyWrapper.get("[data-test='create-shopping-list']");
    expect(createBtnEmpty.attributes("disabled")).toBeDefined();

    const recipe = makeRecipeSummary({ id: "r1", name: "Butter Chicken" });
    const withRecipesWrapper = mountTable([
      { date: wStart, endDate: wEnd, meals: [] },
      { date: wStart, meals: [makePlanEntry({ id: 2, date: "2026-11-30", entryType: "dinner", recipeId: "r1", recipe })] },
    ]);

    const createBtn = withRecipesWrapper.get("[data-test='create-shopping-list']");
    expect(createBtn.attributes("disabled")).toBeUndefined();
    await createBtn.trigger("click");
    expect(mockCreateWeekShoppingList).toHaveBeenCalledTimes(1);
  });

  test("shows Open List and confirmation-gated Update Shopping List when week is already linked", async () => {
    const linked = makeShoppingList({
      id: "list-abc",
      name: "Family Groceries",
      extras: {
        [WEEK_START_EXTRA_KEY]: "2026-11-30",
        [WEEK_END_EXTRA_KEY]: "2026-12-06",
      },
    });
    mockLinkedLists.current = [linked];

    const wStart = new Date(2026, 10, 30);
    const wEnd = new Date(2026, 11, 6);
    const wrapper = mountTable([
      { date: wStart, endDate: wEnd, meals: [] },
      { date: wStart, meals: [] },
    ]);

    expect(wrapper.find("[data-test='create-shopping-list']").exists()).toBe(false);
    expect(wrapper.get("[data-test='open-shopping-list']").attributes("data-to")).toBe("/shopping-lists/list-abc");

    await wrapper.get("[data-test='update-shopping-list']").trigger("click");
    await nextTick();

    const confirmDialog = wrapper.get("[data-test='confirm-dialog']");
    expect(confirmDialog.text()).toContain("Family Groceries");
    expect(mockUpdateWeekShoppingList).not.toHaveBeenCalled();

    await wrapper.get("[data-test='confirm-submit']").trigger("click");
    expect(mockUpdateWeekShoppingList).toHaveBeenCalledTimes(1);
    expect(mockUpdateWeekShoppingList.mock.calls[0]![1]).toEqual(linked);
  });

  test("hides whole-week unassigned strip when empty and shows it when whole-week meals exist", () => {
    const wStart = new Date(2026, 10, 30);
    const wEnd = new Date(2026, 11, 6);

    const noWhole = mountTable([
      { date: wStart, endDate: wEnd, meals: [] },
      { date: wStart, meals: [] },
    ]);
    expect(noWhole.find("[data-test='week-unassigned-strip']").exists()).toBe(false);

    const withWhole = mountTable([
      {
        date: wStart,
        endDate: wEnd,
        meals: [makePlanEntry({ id: 50, date: "2026-11-30", endDate: "2026-12-06", title: "Batch Soup", recipeId: null })],
      },
      { date: wStart, meals: [] },
    ]);
    expect(withWhole.find("[data-test='week-unassigned-strip']").exists()).toBe(true);
    expect(withWhole.get("[data-test='week-unassigned-strip']").text()).toContain("Batch Soup");
  });

  test("always mounts RecipeDialogAddToShoppingList so Add Day to List can open on first click, and disables Create while lists are loading", () => {
    mockLoadingLists.current = true;
    const recipe = makeRecipeSummary({ id: "r1", name: "Butter Chicken" });
    const wStart = new Date(2026, 10, 30);
    const wEnd = new Date(2026, 11, 6);

    const wrapper = mountTable([
      { date: wStart, endDate: wEnd, meals: [] },
      { date: wStart, meals: [makePlanEntry({ id: 2, date: "2026-11-30", entryType: "dinner", recipeId: "r1", recipe })] },
    ]);

    expect(wrapper.find("[data-test='day-shopping-list-dialog']").exists()).toBe(true);
    expect(wrapper.get("[data-test='create-shopping-list']").attributes("disabled")).toBeDefined();
    mockLoadingLists.current = false;
  });

  test("rejects bare pin input for day notes and supports editing existing day notes on mobile", async () => {
    const actions = createActions();
    const wStart = new Date(2026, 10, 30);
    const wEnd = new Date(2026, 11, 6);

    const mobileWrapper = mount(MealPlanTableView, {
      props: {
        mealplans: [
          { date: wStart, endDate: wEnd, meals: [] },
          {
            date: wStart,
            meals: [
              makePlanEntry({ id: 1, date: "2026-11-30", entryType: "snack", title: `${DAY_NOTE_PREFIX}Swim practice`, recipeId: null }),
            ],
          },
        ],
        actions,
        firstDayOfWeek: 1,
      },
      global: {
        mocks: {
          $vuetify: { display: { smAndUp: false } },
          $globals: {
            icons: {
              cartCheck: "cart",
              refresh: "refresh",
              externalLink: "ext",
              createAlt: "plus",
              edit: "edit",
              delete: "del",
              close: "close",
              dotsVertical: "dots",
              potSteam: "pot",
              bowlMixOutline: "bowl",
              diceMultiple: "dice",
              arrowUpDown: "drag",
              check: "check",
            },
          },
        },
        stubs,
      },
    });

    // Bare pin rejected
    await mobileWrapper.get("[data-test='add-day-note-2026-11-30']").trigger("click");
    const dayInput = mobileWrapper.get("[data-test='day-note-input-2026-11-30']");
    await dayInput.setValue("📌   ");
    await dayInput.trigger("keyup.enter");
    expect(actions.createOne).not.toHaveBeenCalled();

    // Existing day note editable on mobile
    await mobileWrapper.get("[data-test='edit-day-note-1']").trigger("click");
    const editInput = mobileWrapper.get("[data-test='edit-day-note-input-1']");
    await editInput.setValue("Weekend trip");
    await editInput.trigger("keyup.enter");
    expect(actions.updateOne).toHaveBeenCalledWith(expect.objectContaining({
      id: 1,
      title: `${DAY_NOTE_PREFIX}Weekend trip`,
    }));
  });
});
