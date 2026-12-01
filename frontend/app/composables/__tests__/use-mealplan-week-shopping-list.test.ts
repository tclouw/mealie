import { beforeEach, describe, expect, test, vi } from "vitest";
import { WEEK_END_EXTRA_KEY, WEEK_START_EXTRA_KEY } from "../mealplan-table-helpers";
import type { TableWeekGroup } from "../mealplan-table-helpers";
import { useMealplanWeekShoppingList } from "../use-mealplan-week-shopping-list";
import {
  makePlanEntry,
  makeRecipeSummary,
  makeShoppingList,
  makeShoppingListItem,
} from "~/tests/factories";

const { mockApi, mockAlert, mockRouterPush } = vi.hoisted(() => ({
  mockApi: {
    shopping: {
      lists: {
        getAll: vi.fn(),
        getOne: vi.fn(),
        createOne: vi.fn(),
        addRecipes: vi.fn(),
        removeRecipe: vi.fn(),
      },
      items: {
        deleteMany: vi.fn(),
      },
    },
  },
  mockAlert: {
    success: vi.fn(),
    error: vi.fn(),
  },
  mockRouterPush: vi.fn(),
}));

vi.mock("~/composables/api", () => ({
  useUserApi: () => mockApi,
}));

vi.mock("~/composables/use-toast", () => ({
  alert: mockAlert,
}));

vi.mock("vue-i18n", async importOriginal => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ locale: { value: "en-US" }, t: (key: string) => key }),
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

vi.mock("#imports", () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

function makeWeek(overrides: Partial<TableWeekGroup> = {}): TableWeekGroup {
  const pasta = makeRecipeSummary({ id: "r-pasta", name: "Penne Pasta" });
  const curry = makeRecipeSummary({ id: "r-curry", name: "Butter Chicken" });
  const meals = [
    makePlanEntry({ id: 1, date: "2026-12-01", entryType: "lunch", recipeId: "r-pasta", recipe: pasta, recipeScale: 2 }),
    makePlanEntry({ id: 2, date: "2026-12-03", entryType: "dinner", recipeId: "r-curry", recipe: curry, recipeScale: 1 }),
    makePlanEntry({ id: 3, date: "2026-12-05", entryType: "lunch", recipeId: "r-pasta", recipe: pasta, recipeScale: 1 }),
  ];

  return {
    key: "2026-12-01_2026-12-07",
    startDate: new Date(2026, 11, 1),
    endDate: new Date(2026, 11, 7),
    weekStartIso: "2026-12-01",
    weekEndIso: "2026-12-07",
    weekEntry: null,
    days: [],
    allMeals: meals,
    ...overrides,
  };
}

describe("useMealplanWeekShoppingList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as Record<string, unknown>).useRouter = () => ({ push: mockRouterPush });
    (globalThis as Record<string, unknown>).useI18n = () => ({
      locale: { value: "en-US" },
      t: (key: string) => key,
    });
  });

  test("refreshes household shopping lists and finds renamed list by extras", async () => {
    const renamed = makeShoppingList({
      id: "list-renamed",
      name: "Holiday Groceries",
      extras: {
        [WEEK_START_EXTRA_KEY]: "2026-12-01",
        [WEEK_END_EXTRA_KEY]: "2026-12-07",
      },
    });
    mockApi.shopping.lists.getAll.mockResolvedValue({ data: { items: [renamed] }, error: null });

    const { refreshShoppingLists, getLinkedList } = useMealplanWeekShoppingList();
    await refreshShoppingLists();

    expect(mockApi.shopping.lists.getAll).toHaveBeenCalledWith(1, -1);
    expect(getLinkedList(makeWeek())).toEqual(renamed);
  });

  test("creates a week shopping list with extras, adds consolidated recipes, and shows toast with View action", async () => {
    const createdList = makeShoppingList({
      id: "list-new",
      name: "Week of Dec 1 – Dec 7, 2026",
      extras: {
        [WEEK_START_EXTRA_KEY]: "2026-12-01",
        [WEEK_END_EXTRA_KEY]: "2026-12-07",
      },
    });
    mockApi.shopping.lists.createOne.mockResolvedValue({ data: createdList, error: null });
    mockApi.shopping.lists.addRecipes.mockResolvedValue({ data: createdList, error: null });

    const { createWeekShoppingList, getLinkedList, syncingWeekKey } = useMealplanWeekShoppingList();
    const week = makeWeek();
    const result = await createWeekShoppingList(week);

    expect(result).toEqual(createdList);
    expect(syncingWeekKey.value).toBeNull();
    expect(mockApi.shopping.lists.createOne).toHaveBeenCalledWith({
      name: "Week of Dec 1 – Dec 7, 2026",
      extras: {
        [WEEK_START_EXTRA_KEY]: "2026-12-01",
        [WEEK_END_EXTRA_KEY]: "2026-12-07",
      },
    });
    expect(mockApi.shopping.lists.addRecipes).toHaveBeenCalledWith("list-new", [
      { recipeId: "r-pasta", recipeIncrementQuantity: 3 },
      { recipeId: "r-curry", recipeIncrementQuantity: 1 },
    ]);
    expect(getLinkedList(week)).toEqual(createdList);
    expect(mockAlert.success).toHaveBeenCalledTimes(1);

    const toastOptions = mockAlert.success.mock.calls[0]?.[2];
    toastOptions?.action?.onClick();
    expect(mockRouterPush).toHaveBeenCalledWith("/shopping-lists/list-new");
  });

  test("updates linked list by deleting >50 recipe items in chunks, keeping manual items, clearing stale refs, and re-adding recipes", async () => {
    const recipeItems = Array.from({ length: 65 }, (_, i) =>
      makeShoppingListItem({
        id: `rec-item-${i}`,
        recipeReferences: [
          { id: `ref-${i}`, shoppingListItemId: `rec-item-${i}`, recipeId: "old-recipe", recipeQuantity: 1, recipeScale: 1 },
        ],
      }),
    );
    const manualItems = [
      makeShoppingListItem({ id: "manual-1", note: "Toilet paper", recipeReferences: [] }),
      makeShoppingListItem({ id: "manual-2", note: "Milk", recipeReferences: [] }),
    ];
    const linked = makeShoppingList({
      id: "list-1",
      name: "Custom Name",
      extras: {
        [WEEK_START_EXTRA_KEY]: "2026-12-01",
        [WEEK_END_EXTRA_KEY]: "2026-12-07",
      },
    });

    mockApi.shopping.lists.getOne
      .mockResolvedValueOnce({
        data: makeShoppingList({ ...linked, listItems: [...recipeItems, ...manualItems] }),
        error: null,
      })
      .mockResolvedValueOnce({
        data: makeShoppingList({
          ...linked,
          listItems: manualItems,
          recipeReferences: [
            { id: "stale-ref-1", shoppingListId: "list-1", recipeId: "stale-recipe", recipeQuantity: 2, recipe: makeRecipeSummary({ id: "stale-recipe" }) },
          ],
        }),
        error: null,
      });
    mockApi.shopping.items.deleteMany.mockResolvedValue({ data: { message: "ok" }, error: null });
    mockApi.shopping.lists.removeRecipe.mockResolvedValue({ data: linked, error: null });
    mockApi.shopping.lists.addRecipes.mockResolvedValue({ data: linked, error: null });

    const { updateWeekShoppingList, syncingWeekKey } = useMealplanWeekShoppingList();
    const ok = await updateWeekShoppingList(makeWeek(), linked);

    expect(ok).toBe(true);
    expect(syncingWeekKey.value).toBeNull();
    expect(mockApi.shopping.items.deleteMany).toHaveBeenCalledTimes(2);
    expect(mockApi.shopping.items.deleteMany.mock.calls[0]?.[0]).toHaveLength(50);
    expect(mockApi.shopping.items.deleteMany.mock.calls[1]?.[0]).toHaveLength(15);
    const allDeletedIds = [
      ...mockApi.shopping.items.deleteMany.mock.calls[0]![0],
      ...mockApi.shopping.items.deleteMany.mock.calls[1]![0],
    ].map((item: { id: string }) => item.id);
    expect(allDeletedIds).not.toContain("manual-1");
    expect(allDeletedIds).not.toContain("manual-2");

    expect(mockApi.shopping.lists.removeRecipe).toHaveBeenCalledWith("list-1", "stale-recipe", 2);
    expect(mockApi.shopping.lists.addRecipes).toHaveBeenCalledWith("list-1", [
      { recipeId: "r-pasta", recipeIncrementQuantity: 3 },
      { recipeId: "r-curry", recipeIncrementQuantity: 1 },
    ]);
    expect(mockAlert.success).toHaveBeenCalledTimes(1);
  });

  test("updates linked list with 0 recipes by clearing recipe items without calling addRecipes", async () => {
    const linked = makeShoppingList({ id: "list-empty" });
    const recipeItem = makeShoppingListItem({
      id: "rec-1",
      recipeReferences: [{ id: "ref-1", shoppingListItemId: "rec-1", recipeId: "r1", recipeQuantity: 1, recipeScale: 1 }],
    });
    mockApi.shopping.lists.getOne
      .mockResolvedValueOnce({ data: makeShoppingList({ ...linked, listItems: [recipeItem] }), error: null })
      .mockResolvedValueOnce({ data: makeShoppingList({ ...linked, listItems: [], recipeReferences: [] }), error: null });
    mockApi.shopping.items.deleteMany.mockResolvedValue({ data: {}, error: null });

    const { updateWeekShoppingList } = useMealplanWeekShoppingList();
    const ok = await updateWeekShoppingList(makeWeek({ allMeals: [] }), linked);

    expect(ok).toBe(true);
    expect(mockApi.shopping.items.deleteMany).toHaveBeenCalledWith([recipeItem]);
    expect(mockApi.shopping.lists.addRecipes).not.toHaveBeenCalled();
    expect(mockAlert.success).toHaveBeenCalledTimes(1);
  });

  test("reports error and clears syncingWeekKey when create fails", async () => {
    mockApi.shopping.lists.createOne.mockResolvedValue({ data: null, error: new Error("boom") });

    const { createWeekShoppingList, syncingWeekKey } = useMealplanWeekShoppingList();
    const result = await createWeekShoppingList(makeWeek());

    expect(result).toBeNull();
    expect(syncingWeekKey.value).toBeNull();
    expect(mockAlert.error).toHaveBeenCalledTimes(1);
  });

  test("blocks createWeekShoppingList while initial refreshShoppingLists is still loading", async () => {
    let resolveLoad!: (value: unknown) => void;
    mockApi.shopping.lists.getAll.mockReturnValue(new Promise(r => (resolveLoad = r)));

    const { refreshShoppingLists, createWeekShoppingList, loading } = useMealplanWeekShoppingList();
    const loadPromise = refreshShoppingLists();
    expect(loading.value).toBe(true);

    const created = await createWeekShoppingList(makeWeek());
    expect(created).toBeNull();
    expect(mockApi.shopping.lists.createOne).not.toHaveBeenCalled();

    resolveLoad({ data: { items: [] }, error: null });
    await loadPromise;
    expect(loading.value).toBe(false);
  });

  test("refreshes shoppingLists to evict a linked list that was deleted elsewhere (getOne failure)", async () => {
    const linked = makeShoppingList({
      id: "list-deleted",
      extras: { [WEEK_START_EXTRA_KEY]: "2026-12-01", [WEEK_END_EXTRA_KEY]: "2026-12-07" },
    });
    mockApi.shopping.lists.getAll
      .mockResolvedValueOnce({ data: { items: [linked] }, error: null })
      .mockResolvedValueOnce({ data: { items: [] }, error: null });
    mockApi.shopping.lists.getOne.mockResolvedValue({ data: null, error: new Error("404") });

    const { refreshShoppingLists, getLinkedList, updateWeekShoppingList } = useMealplanWeekShoppingList();
    await refreshShoppingLists();
    expect(getLinkedList(makeWeek())).toEqual(linked);

    const ok = await updateWeekShoppingList(makeWeek(), linked);
    expect(ok).toBe(false);
    expect(mockAlert.error).toHaveBeenCalledTimes(1);
    expect(getLinkedList(makeWeek())).toBeNull();
  });

  test("aborts update with error if post-delete getOne or removeRecipe fails before addRecipes", async () => {
    const linked = makeShoppingList({ id: "list-1" });
    mockApi.shopping.lists.getOne
      .mockResolvedValueOnce({ data: makeShoppingList({ ...linked, listItems: [] }), error: null })
      .mockResolvedValueOnce({
        data: makeShoppingList({
          ...linked,
          recipeReferences: [
            { id: "ref-1", shoppingListId: "list-1", recipeId: "r-old", recipeQuantity: 1, recipe: makeRecipeSummary({ id: "r-old" }) },
          ],
        }),
        error: null,
      });
    mockApi.shopping.lists.removeRecipe.mockResolvedValue({ data: null, error: new Error("remove failed") });

    const { updateWeekShoppingList } = useMealplanWeekShoppingList();
    const ok = await updateWeekShoppingList(makeWeek(), linked);

    expect(ok).toBe(false);
    expect(mockApi.shopping.lists.addRecipes).not.toHaveBeenCalled();
    expect(mockAlert.error).toHaveBeenCalledTimes(1);
  });
});
