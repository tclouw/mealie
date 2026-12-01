import { mount } from "@vue/test-utils";
import { describe, expect, test, vi } from "vitest";
import { nextTick } from "vue";
import GroupMealPlanEntryDialog from "./GroupMealPlanEntryDialog.vue";
import { makePlanEntry, makeRecipeSummary } from "~/tests/factories";

vi.mock("~/composables/api", () => ({
  useUserApi: () => ({}),
}));

vi.mock("~/composables/use-mealplan-rules", () => ({
  useMealplanRules: () => ({ rules: ref([]) }),
  buildRuleQueryFilter: () => null,
}));

vi.mock("~/composables/use-households", () => ({
  useHouseholdSelf: () => ({ household: ref({ preferences: { firstDayOfWeek: 1 } }), actions: { refresh: vi.fn() } }),
}));

const stubs = {
  "BaseDialog": {
    props: ["modelValue", "submitDisabled"],
    emits: ["update:modelValue", "submit"],
    template: `<div><slot /><button data-test="submit-btn" :disabled="submitDisabled" @click="$emit('submit')">Submit</button></div>`,
  },
  "MealPlanDatePicker": { template: "<div />" },
  "RecipeScaleEditButton": { template: "<div />" },
  "RecipeSelector": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: "<div data-test='recipe-selector' />",
    methods: { reset: vi.fn() },
  },
  "v-card-text": { template: "<div><slot /></div>" },
  "v-row": { template: "<div><slot /></div>" },
  "v-col": { template: "<div><slot /></div>" },
  "v-btn-toggle": {
    props: ["modelValue"],
    template: "<div data-test='entry-mode' :data-mode='modelValue'><slot /></div>",
  },
  "v-btn": { template: "<button><slot /></button>" },
  "v-icon": { template: "<span />" },
  "v-switch": { template: "<div />" },
  "v-select": {
    props: ["modelValue"],
    template: "<div data-test='entry-type' :data-type='modelValue' />",
  },
  "v-text-field": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<input data-test="title-input" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" />`,
  },
  "v-textarea": {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template: `<textarea data-test="text-input" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" />`,
  },
  "v-alert": { template: "<div />" },
};

describe("GroupMealPlanEntryDialog default pre-fill props", () => {
  test("initializes new entry using defaultEntryType and defaultEntryMode and emits create payload", async () => {
    const wrapper = mount(GroupMealPlanEntryDialog, {
      props: {
        modelValue: false,
        date: new Date(2026, 11, 2),
        defaultEntryType: "lunch",
        defaultEntryMode: "note",
      },
      global: {
        mocks: {
          $globals: { icons: { foods: "", silverwareForkKnife: "", textBox: "" } },
        },
        stubs,
      },
    });

    await wrapper.setProps({ modelValue: true });
    await nextTick();

    expect(wrapper.get("[data-test='entry-mode']").attributes("data-mode")).toBe("note");
    expect(wrapper.get("[data-test='entry-type']").attributes("data-type")).toBe("lunch");

    await wrapper.get("[data-test='title-input']").setValue("Penne pasta");
    await wrapper.get("[data-test='submit-btn']").trigger("click");

    const createEvents = wrapper.emitted("create");
    expect(createEvents).toHaveLength(1);
    expect(createEvents![0]![0]).toMatchObject({
      date: "2026-12-02",
      endDate: null,
      entryType: "lunch",
      title: "Penne pasta",
      recipeId: null,
    });
  });

  test("ignores defaultEntryType and defaultEntryMode when editing an existing entry", async () => {
    const recipe = makeRecipeSummary({ id: "r-1", name: "Butter Chicken" });
    const existing = makePlanEntry({
      id: 42,
      date: "2026-12-04",
      entryType: "dinner",
      recipeId: "r-1",
      recipe,
      recipeScale: 2,
    });

    const wrapper = mount(GroupMealPlanEntryDialog, {
      props: {
        modelValue: false,
        entry: existing,
        defaultEntryType: "lunch",
        defaultEntryMode: "note",
      },
      global: {
        mocks: {
          $globals: { icons: { foods: "", silverwareForkKnife: "", textBox: "" } },
        },
        stubs,
      },
    });

    await wrapper.setProps({ modelValue: true });
    await nextTick();

    expect(wrapper.get("[data-test='entry-mode']").attributes("data-mode")).toBe("recipe");
    expect(wrapper.get("[data-test='entry-type']").attributes("data-type")).toBe("dinner");
  });
});
