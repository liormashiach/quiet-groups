// Default values and categories are saved in Hebrew, whatever language the
// person uses, so that "כללי" and "General" stay one category. These helpers
// translate them for display and back again before saving. Anything a person
// typed themselves is returned unchanged.
const STORED_TEXT_KEYS = {
  כללי: "general",
  סופר: "supermarket",
  "הצטיידות גן": "kindergartenSupplies",
  הצטיידות: "supplies",
  "יחידה 1": "oneUnit",
  "מצב מצוין": "excellentCondition",
  "ערכת קניות": "shoppingBundle",
  "ייקבע בהמשך": "locationTbd",
  מומלץ: "recommended",
  "איש קשר": "contactPerson",
  "מנהל הקבוצה": "groupManager",
  "קבוצה שקטה חדשה": "newQuietGroup",
  "חבר קבוצה": "groupMember",
  "חלב וביצים": "milkEggs",
  "מוצרי חלב וביצים": "dairyEggs",
  "פירות וירקות": "produce",
  מזווה: "pantry",
  "מזווה ושימורים": "pantryCanned",
  "בשר ודגים": "meatFish",
  "ניקיון ופארם": "cleaningPharm",
  "ציוד ואירועים": "gearEvents",
  "מוצרי חשמל": "appliances",
  "רכב ותחבורה": "vehicles",
  "תשתיות הבית": "homeSystems",
  "ביטוחים ואחריות": "insurance",
  "בריאות וגוף-נפש": "health",
};

export const SUPPLIES_CATEGORY = "הצטיידות גן";
export const LOCATION_TBD = "ייקבע בהמשך";
const RECIPE_PREFIX = "מתכון: ";

export const isRecipeNote = (value) =>
  Boolean(value?.startsWith(RECIPE_PREFIX.trim()));

export const recipeNote = (title) => `${RECIPE_PREFIX}${title}`;

export function displayStored(value, t) {
  if (!value) return "";
  if (value.startsWith(RECIPE_PREFIX)) {
    return t("stored.recipe", { title: value.slice(RECIPE_PREFIX.length) });
  }
  const key = STORED_TEXT_KEYS[value.trim()];
  return key ? t(`stored.${key}`) : value;
}

export function toStored(text, t) {
  const clean = (text || "").trim();
  const match = Object.entries(STORED_TEXT_KEYS).find(
    ([, key]) => t(`stored.${key}`) === clean,
  );
  return match ? match[0] : clean;
}
