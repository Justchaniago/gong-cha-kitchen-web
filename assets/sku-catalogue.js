// Single SKU catalogue — shared by the Production, Waste, and Dashboard pages.
// Per-SKU structure:
//   id           : Sheet row number (column D) for Production data
//   name         : displayed SKU name
//   uom          : default unit (used in Production)
//   wasteUom     : unit when logged as Waste (Tea Base uses ML for Waste)
//   convert      : normalization factor to base unit for cross-unit comparison (KG→GR ×1000)
//   maxQty       : safe per-batch threshold; entries above this trigger a confirmation
const skuCatalogue = [
  { id: 10, name: "GREEN TEA BASE",                   uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 11, name: "BLACK TEA BASE",                   uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 12, name: "OOLONG TEA BASE",                  uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 13, name: "OOLONG TEA LOKAL BASE",            uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 14, name: "ALISAN TEA BASE",                  uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 15, name: "MILK TEA BASE",                    uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 16, name: "MILK TEA BASE LOKAL",              uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 17, name: "EARL GREY MILK TEA BASE",          uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 18, name: "EARL GREY TEA BASE",               uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 23, name: "GREEN TEA LOKAL BASE",             uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 24, name: "BLACK TEA BASE LOKAL",             uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 25, name: "EARL GREY MILK TEA LOKAL BASE",    uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 26, name: "EARL GREY TEA LOKAL BASE",         uom: "GR", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 19, name: "WINTER MELON BASE",                uom: "ML", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 20, name: "HONEY BASE",                       uom: "ML", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 21, name: "MILK COFFEE BASE",                 uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 22, name: "BLACK COFFEE BASE",                uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 27, name: "MILK COFFEE BERAGAM BASE",         uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 32, name: "PEARL BASE",                       uom: "KG", wasteUom: "KG", convert: 1000, maxQty: 20   },
  { id: 39, name: "MINI PEARL BASE",                  uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 30, name: "AI YU BASE",                       uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 29, name: "HERBAL JELLY BASE",                uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 31, name: "PUDDING BASE",                     uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 37, name: "CHEESE CAKE PUDDING",              uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 33, name: "MILK FOAM BASE",                   uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 36, name: "CHEESE FOAM BASE",                 uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 34, name: "PISTACHIO MILK FOAM BASE",         uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 35, name: "BANANA FOAM BASE",                 uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 38, name: "COFFEE MILK FOAM BASE",            uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 },
  { id: 40, name: "PEACH YOGHURT BASE",               uom: "ML", wasteUom: "ML", convert: 1,    maxQty: 4000 },
  { id: 41, name: "LYCHYEE BASE",                     uom: "GR", wasteUom: "GR", convert: 1,    maxQty: 3000 }
];

// Sheet waste row = production row + this offset (see template rules).
const WASTE_ROW_OFFSET = 33;
