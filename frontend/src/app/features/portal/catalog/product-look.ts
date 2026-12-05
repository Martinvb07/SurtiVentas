/** Icon + colour for a product tile, picked from its category name. */
const RULES: [RegExp, string, string][] = [
  [/grano|arroz|fr[ií]jol|lenteja|cereal/i, 'grain', '#b7791f'],
  [/aceite|grasa/i, 'water_drop', '#d69e2e'],
  [/bebida|gaseosa|jugo|agua/i, 'local_drink', '#2b6cb0'],
  [/aseo|limpieza|detergente|jab[oó]n/i, 'cleaning_services', '#2f855a'],
  [/l[aá]cteo|leche|queso|huevo/i, 'egg', '#c05621'],
  [/panader|harina|galleta/i, 'bakery_dining', '#9c4221'],
  [/caf[eé]|t[eé]/i, 'local_cafe', '#6b4226'],
  [/licor|cerveza|vino/i, 'liquor', '#805ad5'],
  [/mascota/i, 'pets', '#d53f8c'],
  [/snack|dulce|confite/i, 'icecream', '#e53e3e'],
];

export function productLook(category: string | null): { icon: string; color: string } {
  for (const [re, icon, color] of RULES) {
    if (category && re.test(category)) return { icon, color };
  }
  return { icon: 'inventory_2', color: '#4a5568' };
}
