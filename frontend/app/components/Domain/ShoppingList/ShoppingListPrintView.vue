<template>
  <div class="shopping-list-print-container">
    <div class="print-header">
      <h1 class="print-title">
        {{ shoppingList.name }}
      </h1>
      <span class="print-date">{{ formattedDate }}</span>
    </div>

    <div v-if="visibleGroups.length === 0" class="print-empty">
      {{ $t("general.no-data") }}
    </div>

    <div v-else class="print-groups">
      <section
        v-for="[label, items] in visibleGroups"
        :key="label"
        class="print-group"
      >
        <h2 v-if="!onlyHasNoLabelGroup" class="print-group-title">
          {{ label }}
        </h2>
        <ul class="print-items">
          <li
            v-for="item in items"
            :key="item.id"
            class="print-item"
          >
            <span class="print-checkbox" aria-hidden="true" />
            <span class="print-item-text">
              {{ item.display || item.food?.name || item.note || "" }}
            </span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ShoppingListItemOut, ShoppingListOut } from "~/lib/api/types/household";

interface Props {
  shoppingList: ShoppingListOut;
  itemsByLabel: Record<string, ShoppingListItemOut[]>;
}

const props = defineProps<Props>();
const { t } = useI18n();

const formattedDate = computed(() =>
  new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }),
);

const visibleGroups = computed(() =>
  Object.entries(props.itemsByLabel).filter(([, items]) => items && items.length > 0),
);

const onlyHasNoLabelGroup = computed(() => {
  const noLabelText = t("shopping-list.no-label");
  return visibleGroups.value.length === 1 && visibleGroups.value[0]?.[0] === noLabelText;
});
</script>

<style>
@media print {
  body,
  html {
    margin-top: 0 !important;
    background: #fff !important;
    color: #000 !important;
  }

  .shopping-list-print-container {
    display: block !important;
    color: #000;
    background: #fff;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    padding: 0;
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
.shopping-list-print-container {
  display: none;
}

.print-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 2px solid #000;
  padding-bottom: 6px;
  margin-bottom: 14px;
}

.print-title {
  font-size: 20px;
  font-weight: 700;
  margin: 0;
}

.print-date {
  font-size: 12px;
  color: #444;
}

.print-groups {
  column-count: 2;
  column-gap: 24px;
}

.print-group {
  break-inside: avoid;
  margin-bottom: 14px;
}

.print-group-title {
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  border-bottom: 1px solid #888;
  padding-bottom: 2px;
  margin: 0 0 6px 0;
}

.print-items {
  list-style: none;
  margin: 0;
  padding: 0;
}

.print-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 3px 0;
  font-size: 13px;
  line-height: 1.35;
}

.print-checkbox {
  display: inline-block;
  width: 12px;
  height: 12px;
  min-width: 12px;
  border: 1.5px solid #000;
  border-radius: 2px;
  margin-top: 2px;
}

.print-item-text {
  word-break: break-word;
}

.print-empty {
  font-size: 14px;
  color: #555;
}
</style>
