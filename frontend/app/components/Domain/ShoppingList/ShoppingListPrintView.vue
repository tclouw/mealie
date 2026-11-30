<template>
  <div class="shopping-list-print-container">
    <div class="print-header">
      <h1 class="print-title">
        {{ shoppingList.name }}
      </h1>
      <span class="print-meta">
        {{ totalItems }} {{ totalItems === 1 ? "item" : "items" }} &middot; {{ formattedDate }}
      </span>
    </div>

    <div v-if="visibleGroups.length === 0" class="print-empty">
      {{ $t("general.no-data") }}
    </div>

    <table v-else class="print-table">
      <thead>
        <tr>
          <th class="col-check" aria-label="Done" />
          <th class="col-item">Item</th>
          <th class="col-qty">Qty</th>
          <th class="col-unit">Unit</th>
          <th class="col-notes">Notes</th>
        </tr>
      </thead>
      <tbody v-for="[label, items] in visibleGroups" :key="label">
        <tr v-if="!onlyHasNoLabelGroup" class="print-group-row">
          <td colspan="5">{{ label }}</td>
        </tr>
        <tr v-for="item in items" :key="item.id" class="print-item-row">
          <td class="col-check">
            <span class="print-checkbox" aria-hidden="true" />
          </td>
          <td class="col-item">{{ formatItemName(item) }}</td>
          <td class="col-qty">{{ formatQuantity(item) }}</td>
          <td class="col-unit">{{ formatUnit(item) }}</td>
          <td class="col-notes">{{ formatNotes(item) }}</td>
        </tr>
      </tbody>
    </table>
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

const totalItems = computed(() =>
  visibleGroups.value.reduce((sum, [, items]) => sum + items.length, 0),
);

const onlyHasNoLabelGroup = computed(() => {
  const noLabelText = t("shopping-list.no-label");
  return visibleGroups.value.length === 1 && visibleGroups.value[0]?.[0] === noLabelText;
});

function formatItemName(item: ShoppingListItemOut): string {
  if (item.food?.name) {
    if (item.quantity > 1 && item.food.pluralName) {
      return item.food.pluralName;
    }
    return item.food.name;
  }
  return item.note || item.display || "";
}

function formatQuantity(item: ShoppingListItemOut): string {
  if (!item.quantity) {
    return "";
  }
  // Free-text items without a food or unit default to quantity=1 in Mealie; hide noisy "1"
  if (!item.food && !item.unit && item.quantity === 1) {
    return "";
  }
  return Number.isInteger(item.quantity)
    ? String(item.quantity)
    : Number(item.quantity.toFixed(2)).toString();
}

function formatUnit(item: ShoppingListItemOut): string {
  if (!item.unit) {
    return "";
  }
  if (item.unit.useAbbreviation && item.unit.abbreviation) {
    return item.quantity > 1 && item.unit.pluralAbbreviation
      ? item.unit.pluralAbbreviation
      : item.unit.abbreviation;
  }
  if (item.quantity > 1 && item.unit.pluralName) {
    return item.unit.pluralName;
  }
  return item.unit.name || "";
}

function formatNotes(item: ShoppingListItemOut): string {
  // Only show note in Notes column when food is present (otherwise note is already shown in Item)
  if (item.food?.name) {
    return item.note || "";
  }
  return "";
}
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
.shopping-list-print-container {
  display: none;
}

.print-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 2px solid #000;
  padding-bottom: 6px;
  margin-bottom: 12px;
}

.print-title {
  font-size: 20px;
  font-weight: 700;
  margin: 0;
}

.print-meta {
  font-size: 12px;
  color: #444;
}

.print-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  line-height: 1.35;
}

.print-table thead {
  display: table-header-group;
}

.print-table th {
  text-align: left;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #333;
  border-bottom: 1.5px solid #000;
  padding: 5px 8px;
}

.print-table td {
  padding: 5px 8px;
  border-bottom: 1px solid #d9d9d9;
  vertical-align: top;
}

.print-group-row {
  break-after: avoid;
}

.print-group-row td {
  background-color: #f2f2f2;
  font-weight: 700;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #111;
  padding: 6px 8px;
  border-top: 1px solid #bbb;
  border-bottom: 1px solid #bbb;
}

.print-item-row {
  break-inside: avoid;
}

.col-check {
  width: 28px;
  text-align: center !important;
  padding-left: 4px !important;
  padding-right: 4px !important;
}

.col-item {
  width: 36%;
  font-weight: 500;
}

.col-qty {
  width: 9%;
  text-align: right !important;
  white-space: nowrap;
}

.col-unit {
  width: 15%;
  white-space: nowrap;
}

.col-notes {
  width: auto;
  color: #333;
}

.print-checkbox {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 1.5px solid #000;
  border-radius: 2px;
  vertical-align: middle;
}

.print-empty {
  font-size: 14px;
  color: #555;
}
</style>
