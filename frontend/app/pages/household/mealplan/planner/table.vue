<template>
  <v-container class="mx-0 pa-0">
    <MealPlanTableView
      :mealplans="mealplans"
      :actions="actions"
      :first-day-of-week="firstDayOfWeek"
    />
  </v-container>
</template>

<script setup lang="ts">
import MealPlanTableView from "~/components/Domain/Mealplan/MealPlanTableView.vue";
import type { MealsByDate, useMealplans } from "~/composables/use-group-mealplan";

withDefaults(defineProps<{
  mealplans: MealsByDate[];
  actions: ReturnType<typeof useMealplans>["actions"];
  firstDayOfWeek?: number;
}>(), {
  firstDayOfWeek: 0,
});
</script>
