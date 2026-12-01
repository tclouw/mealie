import {
  WEEK_END_EXTRA_KEY,
  WEEK_START_EXTRA_KEY,
  chunkArray,
  consolidateWeekRecipes,
  findLinkedShoppingList,
  formatWeekShoppingListName,
  splitShoppingListItemsForRewrite,
} from "./mealplan-table-helpers";
import type { TableWeekGroup } from "./mealplan-table-helpers";
import { useUserApi } from "~/composables/api";
import { alert } from "~/composables/use-toast";
import type { ShoppingListSummary } from "~/lib/api/types/household";

const DELETE_BATCH_SIZE = 50;

export function useMealplanWeekShoppingList() {
  const api = useUserApi();
  const i18n = useI18n();
  const router = useRouter();

  const shoppingLists = ref<ShoppingListSummary[]>([]);
  const loading = ref(false);
  const loadFailed = ref(false);
  const syncingWeekKey = ref<string | null>(null);

  async function refreshShoppingLists() {
    loading.value = true;
    try {
      const { data, error } = await api.shopping.lists.getAll(1, -1);
      if (error || !data?.items) {
        loadFailed.value = true;
        return;
      }
      loadFailed.value = false;
      shoppingLists.value = data.items as ShoppingListSummary[];
    }
    finally {
      loading.value = false;
    }
  }

  function getLinkedList(week: Pick<TableWeekGroup, "weekStartIso" | "weekEndIso">): ShoppingListSummary | null {
    return findLinkedShoppingList(shoppingLists.value, week.weekStartIso, week.weekEndIso);
  }

  async function createWeekShoppingList(week: TableWeekGroup): Promise<ShoppingListSummary | null> {
    if (loading.value || syncingWeekKey.value) {
      return null;
    }

    const recipes = consolidateWeekRecipes(week.allMeals);
    if (!recipes.length) {
      return null;
    }

    syncingWeekKey.value = week.key;
    try {
      const locale = typeof i18n.locale === "string" ? i18n.locale : i18n.locale?.value;
      const name = formatWeekShoppingListName(week.startDate, week.endDate, locale);
      const { data: created, error: createError } = await api.shopping.lists.createOne({
        name,
        extras: {
          [WEEK_START_EXTRA_KEY]: week.weekStartIso,
          [WEEK_END_EXTRA_KEY]: week.weekEndIso,
        },
      });

      if (createError || !created) {
        alert.error(i18n.t("shopping-list.failed-to-create-shopping-list"));
        return null;
      }

      const { error: addError } = await api.shopping.lists.addRecipes(created.id, recipes);
      const summary = created as unknown as ShoppingListSummary;
      if (!shoppingLists.value.some(list => list.id === summary.id)) {
        shoppingLists.value = [...shoppingLists.value, summary];
      }

      if (addError) {
        alert.error(i18n.t("recipe.failed-to-add-recipes-to-list"));
        return summary;
      }

      alert.success(i18n.t("recipe.successfully-added-to-list"), null, {
        action: {
          message: i18n.t("general.view"),
          onClick: () => router.push(`/shopping-lists/${created.id}`),
        },
      });
      return summary;
    }
    finally {
      syncingWeekKey.value = null;
    }
  }

  async function updateWeekShoppingList(
    week: TableWeekGroup,
    linkedList: ShoppingListSummary,
  ): Promise<boolean> {
    if (loading.value || syncingWeekKey.value) {
      return false;
    }

    syncingWeekKey.value = week.key;
    try {
      const { data: fullList, error: fetchError } = await api.shopping.lists.getOne(linkedList.id);
      if (fetchError || !fullList) {
        alert.error(i18n.t("events.something-went-wrong"));
        await refreshShoppingLists();
        return false;
      }

      const { recipeItems } = splitShoppingListItemsForRewrite(fullList.listItems ?? []);
      for (const batch of chunkArray(recipeItems, DELETE_BATCH_SIZE)) {
        const { error: deleteError } = await api.shopping.items.deleteMany(batch);
        if (deleteError) {
          alert.error(i18n.t("events.something-went-wrong"));
          return false;
        }
      }

      // Check for any leftover list-level recipe references (e.g. recipes whose ingredients were all on-hand)
      const { data: postDeleteList, error: postDeleteError } = await api.shopping.lists.getOne(linkedList.id);
      if (postDeleteError || !postDeleteList) {
        alert.error(i18n.t("events.something-went-wrong"));
        return false;
      }

      const remainingRefs = postDeleteList.recipeReferences ?? [];
      for (const ref of remainingRefs) {
        const { error: removeError } = await api.shopping.lists.removeRecipe(
          linkedList.id,
          ref.recipeId,
          ref.recipeQuantity || 1,
        );
        if (removeError) {
          alert.error(i18n.t("events.something-went-wrong"));
          return false;
        }
      }

      const recipes = consolidateWeekRecipes(week.allMeals);
      if (recipes.length > 0) {
        const { error: addError } = await api.shopping.lists.addRecipes(linkedList.id, recipes);
        if (addError) {
          alert.error(i18n.t("recipe.failed-to-add-recipes-to-list"));
          return false;
        }
      }

      await refreshShoppingLists();
      alert.success(i18n.t("recipe.successfully-added-to-list"), null, {
        action: {
          message: i18n.t("general.view"),
          onClick: () => router.push(`/shopping-lists/${linkedList.id}`),
        },
      });
      return true;
    }
    finally {
      syncingWeekKey.value = null;
    }
  }

  return {
    shoppingLists,
    loading,
    loadFailed,
    syncingWeekKey,
    refreshShoppingLists,
    getLinkedList,
    createWeekShoppingList,
    updateWeekShoppingList,
  };
}
