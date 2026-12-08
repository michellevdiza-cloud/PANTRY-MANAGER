/* ==========================================================
   effect.js — FUNCTIONS lang (walang design dito)
   Ang mga picture at listahan ay nasa index.html;
   ang itsura ay nasa styles.css.

   PAANO NAKAAYOS ANG FILE (para madaling i-explain sa defense):
     1. Shortcuts at storage keys
     2. Storage helpers (readStorage / writeStorage)
        - LAHAT ng localStorage ay dumadaan dito
     3. Helpers para sa ingredient (readCard, checkLowStock, ...)
     4. Ingredient cards (add, update qty, remove)
     5. Shopping list
     6. Recipe suggestions
     7. Render (pag-update ng screen), search at navigation
     8. Events at pagsisimula ng app (init)
     9. My Own Recipe feature (add, edit, remove, restore)

   DATABASE LATER:
   Localstorage pa lang ang gamit natin. Sa mga lugar na may
   "DATABASE LATER" na comment, doon ilalagay ang fetch() papunta
   sa PHP file kapag may database na. Wala pang fetch() ngayon.
   ========================================================== */

/* ---------- 1. Shortcuts at storage keys ---------- */

// Maikling pangalan para sa querySelector (isa) at querySelectorAll (lahat)
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

// Lahat ng pangalan ng localStorage nasa iisang lugar
const STORAGE_KEY = "pts_html_v1";
const IMAGE_STORAGE_KEY = "pantry_saved_ingredient_images";
const MY_RECIPE_KEY = "pantry_manager_custom_recipes";
const BUILTIN_KEY = "pantry_manager_builtin_recipes";
const BUILTIN_ORIGINAL_KEY = "pantry_manager_builtin_original_recipes";
const RECIPE_MEMORY_KEY = "pantry_saved_recipe_details";

// Ang state ay ang mga datos na sine-save natin:
// qty = dami ng bawat ingredient, removed = mga tinanggal na ingredient,
// added = mga idinagdag ng user, purchased = mga nabili sa shopping list
const state = { qty: {}, removed: [], added: [], purchased: [] };

/* ---------- 2. Storage helpers ---------- */

/** Binabasa ang laman ng localStorage. Kapag walang laman o may error, ibabalik ang fallback. */
function readStorage(key, fallback) {
  // DATABASE LATER: kapag database na, dito (o sa mga function na tumatawag dito)
  // ilalagay ang fetch() na GET papunta sa PHP para kumuha ng datos.
  try {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : fallback;
  } catch (error) {
    return fallback;
  }
}

/** Sine-save ang datos sa localStorage. Ibabalik ang true kung nagtagumpay, false kung hindi. */
function writeStorage(key, value) {
  // DATABASE LATER: dito ilalagay ang fetch() na POST/PUT papunta sa PHP para mag-save.
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
}

/** Kinukuha ang lahat ng naka-save na picture ng ingredients. */
function getSavedIngredientImages() {
  return readStorage(IMAGE_STORAGE_KEY, {});
}

/** Sine-save ang picture ng isang ingredient para hindi mawala kahit tanggalin ang card. */
function saveIngredientImage(key, image) {
  if (!key || !image) return;

  const images = getSavedIngredientImages();
  images[key] = image;

  if (!writeStorage(IMAGE_STORAGE_KEY, images)) {
    console.error("Unable to save ingredient picture");
  }
}

/** Kinukuha ang dating na-save na picture ng ingredient (o walang laman kung wala). */
function getIngredientImage(key) {
  return getSavedIngredientImages()[key] || "";
}

/** Kinukuha ang datos ng pantry mula sa localStorage papunta sa state. */
function loadState() {
  // DATABASE LATER: fetch() na GET ng listahan ng ingredients mula sa PHP.
  Object.assign(state, readStorage(STORAGE_KEY, {}));
}

/** Kinokolekta ang kasalukuyang datos mula sa mga card at sine-save sa localStorage. */
function saveState() {
  state.qty = {};
  getAllCards().forEach(
    (card) => (state.qty[card.dataset.key] = +card.dataset.qty),
  );
  state.added = $$("#cards .card[data-added]").map(readCard);

  // DATABASE LATER: fetch() na POST/PUT ng state papunta sa PHP.
  writeStorage(STORAGE_KEY, state);
}

/* ---------- 3. Helpers para sa ingredient ---------- */

/** Ginagawang key ang pangalan. Halimbawa: "Soy Sauce" → "soy-sauce". */
function makeKey(text) {
  return text.trim().toLowerCase().replace(/\s+/g, "-");
}

/** Ibinabalik ang petsa (YYYY-MM-DD) pagkalipas ng ilang araw mula ngayon. */
function getDateAfterDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Nire-round sa 2 decimal para hindi magulo ang numero (hal. 0.1 + 0.2). */
function roundQty(number) {
  return +number.toFixed(2);
}

/** Binabasa ang datos ng isang ingredient mula sa card sa HTML (data-* attributes). */
function readCard(card) {
  return {
    key: card.dataset.key,
    name: card.dataset.name,
    qty: +card.dataset.qty,
    unit: card.dataset.unit,
    min: +card.dataset.min,
    exp: card.dataset.exp || "",
    img: $("img", card).getAttribute("src") || "",
  };
}

/** Tinitingnan kung LOW na ang isang ingredient (qty ay pareho o mas mababa sa min). */
function isLowStock(item) {
  return item.qty <= item.min;
}

/** Ibinabalik ang lahat ng card na LOW na ang stock. */
function checkLowStock() {
  return getAllCards().filter((card) => isLowStock(readCard(card)));
}

/** Kinukuwenta kung ilan ang dapat bilhin (hanggang doble ng minimum). */
function getAmountToBuy(item) {
  return Math.max(roundQty(item.min * 2 - item.qty), 1);
}

/** Kinukuwenta kung ilang araw na lang bago mag-expire. Null kung walang expiration date. */
function getDaysLeft(item) {
  if (!item.exp) return null;
  const today = new Date().setHours(0, 0, 0, 0);
  const expiry = new Date(item.exp + "T00:00:00");
  return Math.ceil((expiry - today) / 864e5);
}

/** Ibinabalik ang level at text ng expiry (Expired, Today, 3d left, Fresh). */
function getExpiryStatus(days) {
  if (days === null) return { level: "none", text: "" };
  if (days < 0) return { level: "bad", text: "Expired" };
  if (days <= 3)
    return { level: "warn", text: days === 0 ? "Today" : days + "d left" };
  return { level: "ok", text: "Fresh" };
}

/** Ibinabalik ang lahat ng ingredient card sa listahan. */
function getAllCards() {
  return $$("#cards .card");
}

/** Hinahanap ang card ayon sa data-key. */
function findCardByKey(key) {
  return getAllCards().find((card) => card.dataset.key === key);
}

/** Naglalabas ng maikling mensahe (toast) na nawawala pagkalipas ng 1.8 segundo. */
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("on");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("on"), 1800);
}

/* ---------- 4. Ingredient cards ---------- */

/** Nilalagay ang picture sa card at sine-save ito para magamit ulit. */
function setCardPicture(card, image, name) {
  const img = $("img", card);
  img.src = image;
  img.alt = name;
  $(".photo", card).classList.remove("no-img");
  saveIngredientImage(card.dataset.key, image);
}

/** Nilalagyan ng aria-label ang +, − at 🗑 ng bagong card para alam ng screen reader kung anong item. */
function setCardButtonLabels(card, name) {
  $('[data-act="dec"]', card).setAttribute(
    "aria-label",
    "Bawasan ang dami ng " + name,
  );
  $('[data-act="inc"]', card).setAttribute(
    "aria-label",
    "Dagdagan ang dami ng " + name,
  );
  $('[data-act="del"]', card).setAttribute(
    "aria-label",
    "Alisin ang " + name + " sa pantry",
  );
}

/** Gumagawa ng bagong card mula sa <template id="cardTpl"> at idinadagdag sa listahan. */
function addCardToPantry(data) {
  const card = $("#cardTpl").content.firstElementChild.cloneNode(true);

  // Inilalagay ang datos sa data-* attributes ng card
  Object.assign(card.dataset, {
    key: data.key,
    name: data.name,
    qty: data.qty,
    unit: data.unit,
    min: data.min,
    exp: data.exp || "",
    added: "1",
  });

  $(".name", card).textContent = data.name;
  setCardButtonLabels(card, data.name);

  // Gamitin ang bagong picture, o ang dating naka-save na picture
  const finalImage = data.img || getIngredientImage(data.key);
  if (finalImage) setCardPicture(card, finalImage, data.name);

  $("#cards").appendChild(card);
  return card;
}

/** Ina-update ang numero, LOW at expiry na nakikita sa isang card. */
function updateCardDisplay(card) {
  const item = readCard(card);
  $(".v-qty", card).textContent = `${item.qty} ${item.unit}`;
  $(".v-min", card).textContent = `${item.min} ${item.unit}`;
  $(".v-exp", card).textContent = item.exp || "—";
  card.classList.toggle("low", isLowStock(item));

  const status = getExpiryStatus(getDaysLeft(item));
  card.dataset.expiry = status.level;
  $(".flag-exp", card).textContent = status.text;
}

/** Dinadagdagan (direction = 1) o binabawasan (direction = -1) ang qty. g at ml ay 50 ang hakbang, iba ay 1. */
function updateQty(card, direction) {
  const unit = card.dataset.unit;
  const step = unit === "g" || unit === "ml" ? 50 : 1;

  // DATABASE LATER: fetch() na PUT/POST ng bagong qty ng ingredient na ito papunta sa PHP.
  card.dataset.qty = Math.max(
    0,
    roundQty(+card.dataset.qty + direction * step),
  );
}

/** Nagdadagdag ng ingredient mula sa form. Kapag meron na, dinadagdagan lang ang qty. */
function addIngredient() {
  const name = $("#fName").value.trim();
  if (!name) return showToast("Ilagay ang pangalan ng ingredient");

  const key = makeKey(name);
  const qty = Math.max(0, +$("#fQty").value || 0);
  const existing = findCardByKey(key);

  // Bagong picture na tinype, o ang dating naka-save na picture
  const enteredImage = resolvePicture($("#fImage").value.trim());
  const finalImage = enteredImage || getIngredientImage(key);

  // DATABASE LATER: fetch() na POST ng bagong ingredient (o dagdag qty) papunta sa PHP.
  if (existing) {
    existing.dataset.qty = roundQty(+existing.dataset.qty + qty);
    if (enteredImage) setCardPicture(existing, enteredImage, name);
    showToast("Updated " + existing.dataset.name);
  } else {
    addCardToPantry({
      key,
      name,
      qty,
      unit: $("#fUnit").value,
      min: Math.max(0, +$("#fMin").value || 0),
      exp: $("#fExp").value,
      img: finalImage,
    });
    showToast("Added " + name);
  }

  clearAddIngredientForm();
  saveState();
  renderAll();
}

/** Nililinis ang form pagkatapos magdagdag. Ang qty ay ibinabalik sa 1. */
function clearAddIngredientForm() {
  ["#fName", "#fImage", "#fExp"].forEach(
    (selector) => ($(selector).value = ""),
  );
  $("#fQty").value = 1;
}

/** Nag-aalis ng ingredient (may tanong muna kung sigurado). */
function removeIngredient(card) {
  if (!confirm("Remove " + card.dataset.name + " from the pantry?")) return;

  // I-save muna ang picture bago tanggalin
  const ingredient = readCard(card);
  if (ingredient.img) saveIngredientImage(ingredient.key, ingredient.img);

  // Ang built-in na ingredient (galing sa HTML) ay isinusulat sa removed para hindi na bumalik
  if (!card.dataset.added) state.removed.push(card.dataset.key);

  // DATABASE LATER: fetch() na DELETE ng ingredient na ito papunta sa PHP.
  card.remove();
  showToast("Removed " + ingredient.name);
}

/** Pangalan ng ingredient (hal. "egg") → file ng picture. Kung hindi, ang tinype mismo (URL/file) ang gagamitin. */
function resolvePicture(value) {
  if (!value) return "";
  const match = findCardByKey(makeKey(value));
  return match ? $("img", match).getAttribute("src") : value;
}

/* ---------- 5. Shopping list ---------- */

/** Kinokopya ang isang template (hal. #shopTpl) at nilalagyan ng pangalan, note at picture. */
function makeTemplateRow(templateSelector, { name, note, img }) {
  const row = $(templateSelector).content.firstElementChild.cloneNode(true);
  $(".s-name", row).textContent = name;
  $(".s-note", row).textContent = note;
  $("img", row).src = img;
  return row;
}

/** Ipinapakita ang shopping list: mga kailangang bilhin at mga nabili na. */
function renderShoppingList(lowCards) {
  const todo = $("#shopTodo");
  const done = $("#shopDone");
  todo.replaceChildren();
  done.replaceChildren();

  // Mga kailangang bilhin (galing sa low-stock)
  lowCards.forEach((card) => {
    const item = readCard(card);
    const row = makeTemplateRow("#shopTpl", {
      name: item.name,
      note: `Bilhin ${getAmountToBuy(item)} ${item.unit} · may ${item.qty}`,
      img: item.img,
    });
    const checkbox = $(".chk", row);
    checkbox.dataset.act = "buy";
    checkbox.dataset.key = item.key;
    todo.appendChild(row);
  });

  // Mga nabili na (naka-check)
  state.purchased.forEach((purchase, index) => {
    const row = makeTemplateRow("#shopTpl", {
      name: purchase.name,
      note: `+${purchase.amt} ${purchase.unit} added to pantry`,
      img: purchase.img,
    });
    row.classList.add("done");
    const checkbox = $(".chk", row);
    checkbox.checked = true;
    checkbox.dataset.act = "undo";
    checkbox.dataset.k = index;
    done.appendChild(row);
  });

  $("#shopEmpty").hidden = lowCards.length > 0;
  $("#shopDoneWrap").hidden = state.purchased.length === 0;
}

/** Kapag na-check ang item sa shopping list, idinadagdag ang binili sa pantry. */
function markBought(key) {
  const card = findCardByKey(key);
  if (!card) return;

  const item = readCard(card);
  const amount = getAmountToBuy(item);

  // DATABASE LATER: fetch() na POST ng pagbili (at bagong qty) papunta sa PHP.
  card.dataset.qty = roundQty(item.qty + amount);
  state.purchased.push({
    key,
    name: item.name,
    img: item.img,
    unit: item.unit,
    amt: amount,
  });
  showToast(item.name + " restocked");
}

/** Kapag na-uncheck ang nabili na, ibinabawas ulit ang idinagdag at inaalis sa purchased. */
function undoBought(index) {
  const purchase = state.purchased[index];
  if (!purchase) return;

  // DATABASE LATER: fetch() na PUT/DELETE para bawiin ang pagbili.
  const card = findCardByKey(purchase.key);
  if (card)
    card.dataset.qty = Math.max(0, roundQty(+card.dataset.qty - purchase.amt));
  state.purchased.splice(index, 1);
}

/** Binubura ang listahan ng mga nabili na ("Clear purchased" button). */
function clearPurchased() {
  state.purchased = [];
}

/* ---------- 6. Recipe suggestions ---------- */

/** Ibinabalik ang set ng mga key ng ingredient na meron pa (qty ay higit sa 0). */
function getOwnedKeys() {
  return new Set(
    getAllCards()
      .filter((card) => +card.dataset.qty > 0)
      .map((card) => card.dataset.key),
  );
}

/** Ina-update ang isang recipe: ilan ang meron, progress bar, at kulay. Ibinabalik ang porsyento. */
function updateRecipeCard(recipe, owned) {
  const keys = recipe.dataset.ing.split(" ");
  const ownedKeys = keys.filter((key) => owned.has(key));
  const percent = Math.round((ownedKeys.length / keys.length) * 100);

  $$(".tag", recipe).forEach((tag) => {
    const hasIt = owned.has(tag.dataset.key);
    tag.classList.toggle("have", hasIt);
    tag.classList.toggle("miss", !hasIt);
  });

  $(".rcount", recipe).textContent =
    `${ownedKeys.length}/${keys.length} ingredients on hand`;
  $("progress", recipe).value = percent;
  recipe.dataset.level =
    percent === 100 ? "full" : percent >= 60 ? "mid" : "low";
  return percent;
}

/** Ina-update ang lahat ng recipe at inaayos mula pinakamarami ang meron hanggang pinakakaunti. */
function renderRecipes() {
  const owned = getOwnedKeys();
  const list = $("#recipeList");

  const scored = $$(".recipe", list).map((recipe) => ({
    recipe,
    percent: updateRecipeCard(recipe, owned),
  }));

  scored
    .sort((a, b) => b.percent - a.percent)
    .forEach((item) => list.appendChild(item.recipe));
}

/* ---------- 7. Render, search at navigation ---------- */

/** Inilalagay ang mga bilang sa Home (total, low, expiring) at ang badge ng Low-Stock at Shopping. */
function updateStats(total, lowCount, expiringCount) {
  $("#sTotal").textContent = total;
  $("#sLow").textContent = lowCount;
  $("#sExp").textContent = expiringCount;
  $("#lowCount").textContent = lowCount;
  document.body.dataset.lowcount = lowCount;

  for (const id of ["#bLow", "#bShop"]) {
    $(id).hidden = !lowCount;
    $(id).textContent = lowCount;
  }
}

/** Ipinapakita ang maliliit na chip ng low-stock items sa Home (hanggang 8). */
function renderHomeLowStrip(lowCards) {
  const strip = $("#homeLowStrip");
  strip.replaceChildren();

  lowCards.slice(0, 8).forEach((card) => {
    const item = readCard(card);
    const chip = $("#chipTpl").content.firstElementChild.cloneNode(true);
    $(".c-name", chip).textContent = item.name;
    $("img", chip).src = item.img;
    strip.appendChild(chip);
  });

  $("#homeLow").hidden = lowCards.length === 0;
}

/** Ang pangunahing render: ina-update ang LAHAT ng nakikita sa screen. Tinatawag pagkatapos ng bawat pagbabago. */
function renderAll() {
  const cards = getAllCards();
  cards.forEach(updateCardDisplay);

  const items = cards.map(readCard);
  const lowCards = checkLowStock();
  const expiring = items.filter((item) => {
    const days = getDaysLeft(item);
    return days !== null && days <= 3;
  });

  updateStats(items.length, lowCards.length, expiring.length);
  renderHomeLowStrip(lowCards);
  filterCards();
  renderRecipes();
  renderShoppingList(lowCards);
}

/** Search box: itinatago ang mga card na hindi tugma sa tinype. */
function filterCards() {
  const query = $("#q").value.trim().toLowerCase();
  let shown = 0;

  getAllCards().forEach((card) => {
    const match = card.dataset.name.toLowerCase().includes(query);
    card.hidden = !match;
    if (match) shown++;
  });

  $("#noResult").hidden = shown > 0 || document.body.dataset.view !== "pantry";
}

// Mga pwedeng screen (view)
const VIEWS = ["home", "pantry", "low", "manage", "suggest", "shop"];

/** Naglilipat ng screen. Ang CSS ang nagpapakita ng tamang screen ayon sa body[data-view]. */
function showView(view) {
  view = VIEWS.includes(view) ? view : "home";
  document.body.dataset.view = view;

  if (view === "home")
    history.replaceState(null, "", location.pathname + location.search);
  else location.hash = view;

  filterCards();
  window.scrollTo(0, 0);
}

/* ---------- 8. Events at pagsisimula ---------- */

// Kung anong function ang tatakbo para sa bawat data-act ng button/checkbox sa HTML
const buttonActions = {
  inc: (el) => updateQty(el.closest(".card"), 1),
  dec: (el) => updateQty(el.closest(".card"), -1),
  del: (el) => removeIngredient(el.closest(".card")),
  buy: (el) => markBought(el.dataset.key),
  undo: (el) => undoBought(+el.dataset.k),
  clear: () => clearPurchased(),
};

/** Isang event handler para sa lahat ng button (data-go para lumipat, data-act para sa aksyon). */
function handleAction(event) {
  const nav = event.target.closest("[data-go]");
  if (nav && event.type === "click") return showView(nav.dataset.go);

  const el = event.target.closest("[data-act]");
  if (!el) return;

  // Ang checkbox ay "change" event; ang button ay "click" event
  const isCheckbox = el.type === "checkbox";
  if ((event.type === "change") !== isCheckbox) return;

  buttonActions[el.dataset.act](el);
  saveState();
  renderAll();
}

/** Kapag sira ang picture, ipinapakita ang placeholder (CSS ang bahala sa itsura). */
function handleBrokenImage(event) {
  if (event.target.tagName === "IMG") {
    event.target.closest(".photo, .thumb")?.classList.add("no-img");
  }
}

/** Inilalagay ang lahat ng event listener. */
function setupEvents() {
  document.addEventListener("click", handleAction);
  document.addEventListener("change", handleAction);
  $("#addBtn").addEventListener("click", addIngredient);
  $("#q").addEventListener("input", filterCards);
  addEventListener("hashchange", () => showView(location.hash.slice(1)));
  document.addEventListener("error", handleBrokenImage, true);
}

/** Inaayos ang isang card galing sa HTML: expiration date, picture save, at tinanggal na. */
function prepareSeedCard(card) {
  // data-exp-in (ilang araw) → ginagawang totoong petsa
  if (card.dataset.expIn !== undefined) {
    card.dataset.exp = getDateAfterDays(+card.dataset.expIn);
  }

  // I-save ang orihinal na picture bago ito matanggal
  const originalImage = $("img", card)?.getAttribute("src") || "";
  if (originalImage) saveIngredientImage(card.dataset.key, originalImage);

  if (state.removed.includes(card.dataset.key)) card.remove();
}

/** Ibinabalik ang naka-save na qty sa bawat card. */
function restoreSavedQty() {
  getAllCards().forEach((card) => {
    if (card.dataset.key in state.qty)
      card.dataset.qty = state.qty[card.dataset.key];
  });
}

/** Simula ng app. */
function init() {
  setupEvents();
  loadState();

  getAllCards().forEach(prepareSeedCard);
  state.added.forEach((item) => addCardToPantry(item));
  restoreSavedQty();

  renderAll();
  showView(location.hash.slice(1));
}
init();

/* ==========================================
   9. MY OWN RECIPE FEATURE
   Automatic na lumalabas sa FOOD SUGGESTIONS
   ========================================== */

(function () {
  "use strict";

  // ----- Mga element sa HTML -----
  const nameInput = document.getElementById("myFoodName");
  const imageInput = document.getElementById("myFoodImage");
  const ingredientsInput = document.getElementById("myFoodIngredients");
  const procedureInput = document.getElementById("myFoodProcedure");
  const preview = document.getElementById("myFoodPreview");
  const addButton = document.getElementById("myAddFoodBtn");
  const toggleButton = document.getElementById("toggleMyRecipeForm");
  const recipeFormPanel = document.getElementById("myRecipeFormPanel");
  const recipeList = document.getElementById("recipeList");

  /** Binubuksan (true) o isinasara (false) ang form ng sariling recipe, kasama ang text ng button. */
  function setRecipeFormOpen(isOpen) {
    recipeFormPanel.hidden = !isOpen;
    toggleButton.textContent = isOpen
      ? "− Close Recipe Form"
      : "+ Add Food to Suggestions";
  }

  toggleButton.addEventListener("click", function () {
    setRecipeFormOpen(recipeFormPanel.hidden);
  });

  if (
    !nameInput ||
    !imageInput ||
    !ingredientsInput ||
    !procedureInput ||
    !preview ||
    !addButton ||
    !recipeList
  ) {
    console.error("My Own Recipe: Missing HTML element.");
    return;
  }

  // ----- Mga variable ng feature -----
  let myRecipes = readStorage(MY_RECIPE_KEY, []); // mga sariling recipe ng user
  let editingRecipeId = null; // id ng recipe na ine-edit (null = nagdadagdag lang)
  let editingBuiltin = false; // true kung built-in na recipe (galing HTML) ang ine-edit
  let editingFood = null; // buong datos ng recipe na ine-edit

  // Mga pagbabago sa built-in na recipe: removed = tinanggal, edited = na-edit
  const builtinStore = { removed: [], edited: {} };
  const savedBuiltin = readStorage(BUILTIN_KEY, {}) || {};
  if (Array.isArray(savedBuiltin.removed))
    builtinStore.removed = savedBuiltin.removed;
  if (savedBuiltin.edited && typeof savedBuiltin.edited === "object")
    builtinStore.edited = savedBuiltin.edited;

  // ----- Storage ng recipes -----

  /** Kinukuha ang naka-save na detalye ng recipes (kahit natanggal na). */
  function getSavedRecipeDetails() {
    return readStorage(RECIPE_MEMORY_KEY, {});
  }

  /** Sine-save ang pangalan, picture, ingredients at procedure para magamit ulit kahit natanggal. */
  function saveRecipeDetails(food) {
    if (!food || !food.name) return;

    const saved = getSavedRecipeDetails();
    saved[makeKey(food.name)] = {
      name: food.name,
      image: food.image || "",
      ingredients: food.ingredients || "",
      procedure: food.procedure || "",
      emoji: food.emoji || "",
    };

    if (!writeStorage(RECIPE_MEMORY_KEY, saved)) {
      console.error("Unable to save recipe details");
    }
  }

  /** Sine-save ang mga pagbabago sa built-in na recipes. True kung nagtagumpay. */
  function saveBuiltinStore() {
    return writeStorage(BUILTIN_KEY, builtinStore);
  }

  /** Kinukuha ang orihinal na kopya ng built-in na recipes. */
  function getBuiltinOriginals() {
    return readStorage(BUILTIN_ORIGINAL_KEY, {});
  }

  /** Sine-save ang orihinal na kopya ng built-in na recipes. */
  function saveBuiltinOriginals(originals) {
    const saved = writeStorage(BUILTIN_ORIGINAL_KEY, originals);
    if (!saved) console.error("Unable to save original recipes");
    return saved;
  }

  /** Sine-save ang mga sariling recipe ng user. True kung nagtagumpay. */
  function saveMyRecipes() {
    return writeStorage(MY_RECIPE_KEY, myRecipes);
  }

  // ----- Ingredient aliases (Tagalog → key ng ingredient) -----

  const ingredientAliases = {
    manok: "chicken",
    chicken: "chicken",
    baboy: "pork",
    pork: "pork",
    bawang: "garlic",
    garlic: "garlic",
    sibuyas: "onion",
    onion: "onion",
    kamatis: "tomato",
    tomato: "tomato",
    mantika: "oil",
    "cooking oil": "oil",
    oil: "oil",
    patatas: "potato",
    potato: "potato",
    itlog: "egg",
    eggs: "egg",
    egg: "egg",
    gatas: "milk",
    milk: "milk",
    kanin: "rice",
    rice: "rice",
    toyo: "toyo",
    "soy sauce": "toyo",
    pasta: "pasta",
    keso: "cheese",
    cheese: "cheese",
    tinapay: "bread",
    bread: "bread",
    asukal: "sugar",
    sugar: "sugar",
    asin: "salt",
    salt: "salt",
    bigas: "rice",
    mantikilya: "butter",
    butter: "butter",
    "magic sarap": "sarap",
    sarap: "sarap",
  };

  /** Ginagawang key ang pangalan ng ingredient (hal. "Manok" → "chicken") para matugma sa pantry. */
  function getIngredientKey(name) {
    const cleaned = name.trim().toLowerCase();
    return ingredientAliases[cleaned] || makeKey(cleaned);
  }

  // ----- Preview ng picture at form -----

  /** Ipinapakita ang preview ng picture kapag may link; itinatago kapag wala. */
  function showFoodPreview(src) {
    if (src) {
      preview.src = src;
      preview.hidden = false;
    } else {
      preview.removeAttribute("src");
      preview.hidden = true;
    }
  }

  imageInput.addEventListener("input", function () {
    showFoodPreview(this.value.trim());
  });

  preview.addEventListener("error", function () {
    preview.hidden = true;
  });

  /** Nililinis ang form at ibinabalik sa "Add" mode. */
  function resetForm() {
    nameInput.value = "";
    imageInput.value = "";
    ingredientsInput.value = "";
    procedureInput.value = "";

    editingRecipeId = null;
    editingBuiltin = false;
    editingFood = null;

    showFoodPreview("");
    addButton.textContent = "Save My Recipe";
  }

  /** Inilalagay ang datos ng recipe sa form para ma-edit. */
  function startEdit(food) {
    nameInput.value = food.name;
    imageInput.value = food.image || "";
    ingredientsInput.value = food.ingredients;
    procedureInput.value = food.procedure;
    showFoodPreview(food.image || "");

    editingRecipeId = food.id;
    editingBuiltin = Boolean(food.builtin);
    editingFood = food;

    setRecipeFormOpen(true);
    addButton.textContent = "Save Changes";
    recipeFormPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ----- Pag-alis ng recipe -----

  /** Hinahanap ang built-in na recipe element ayon sa id. */
  function findBuiltinEl(id) {
    return $$("#recipeList [data-builtin-id]").find(
      (el) => el.dataset.builtinId === id,
    );
  }

  /** Nag-aalis ng recipe (may tanong muna). Ang built-in ay mailalagay sa Restore list. */
  function removeRecipe(food) {
    if (!confirm("Are you sure you want to remove " + food.name + "?")) return;

    // DATABASE LATER: fetch() na DELETE ng recipe na ito papunta sa PHP.
    if (food.builtin) {
      if (!builtinStore.removed.includes(food.id))
        builtinStore.removed.push(food.id);

      // HUWAG burahin ang saved recipe details
      saveBuiltinStore();

      const el = findBuiltinEl(food.id);
      if (el) el.remove();

      renderRestorePanel();
    } else {
      // Mag-iwan ng kopya bago alisin
      saveRecipeDetails(food);

      myRecipes = myRecipes.filter((item) => item.id !== food.id);
      saveMyRecipes();
      displayMyRecipes();
    }

    if (editingRecipeId === food.id) resetForm();
  }

  // ----- Paggawa ng mga element -----

  /** Gumagawa ng button na may class, text at click handler. */
  function makeButton(className, text, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    button.addEventListener("click", onClick);
    return button;
  }

  /** Gumagawa ng Edit at Remove button para sa isang recipe. */
  function makeActionButtons(food) {
    const editButton = makeButton(
      "my-edit-recipe",
      "✏️ Edit Recipe",
      function (event) {
        event.preventDefault(); // para hindi magbukas/magsara ang <details>
        event.stopPropagation();
        startEdit(food);
      },
    );

    const deleteButton = makeButton(
      "my-delete-recipe",
      "🗑 Remove Recipe",
      function (event) {
        event.preventDefault();
        event.stopPropagation();
        removeRecipe(food);
      },
    );

    const container = document.createElement("div");
    container.className = "recipe-action-buttons";
    container.append(editButton, deleteButton);
    return container;
  }

  /** Gumagawa ng <summary> ng recipe: picture (o emoji), pangalan, bilang at progress. */
  function makeRecipeSummary(food) {
    const summary = document.createElement("summary");

    let thumb;
    if (food.image) {
      thumb = document.createElement("img");
      thumb.src = food.image;
      thumb.alt = food.name;
      thumb.className = "recipe-photo";
    } else {
      thumb = document.createElement("span");
      thumb.className = "emoji";
      thumb.setAttribute("aria-hidden", "true");
      thumb.textContent = food.emoji || "🍽️";
    }

    const info = document.createElement("span");
    info.className = "rinfo";

    const title = document.createElement("b");
    title.textContent = food.name;

    const count = document.createElement("small");
    count.className = "rcount";

    const progress = document.createElement("progress");
    progress.max = 100;
    progress.value = 0;
    progress.setAttribute("aria-label", "Porsyento ng sangkap na meron ka na");

    info.append(title, count, progress);
    summary.append(thumb, info);
    return summary;
  }

  /** Gumagawa ng mga tag ng ingredients (isang tag bawat ingredient). */
  function makeRecipeTags(ingredientData) {
    const tags = document.createElement("div");
    tags.className = "tags";

    ingredientData.forEach((item) => {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.dataset.key = item.key;
      tag.textContent = item.name;
      tags.appendChild(tag);
    });

    return tags;
  }

  /** Gumagawa ng numbered list ng mga hakbang sa pagluluto (isang linya = isang hakbang). */
  function makeRecipeSteps(procedureText) {
    const steps = document.createElement("ol");

    procedureText
      .split("\n")
      .map((step) => step.trim())
      .filter(Boolean)
      .forEach((step) => {
        const li = document.createElement("li");
        li.textContent = step.replace(/^\d+[\s.)-]*/, ""); // tinatanggal ang "1." sa unahan
        steps.appendChild(li);
      });

    return steps;
  }

  /** Gumagawa ng buong recipe card (<details>) mula sa datos ng recipe. */
  function createRecipeCard(food) {
    const card = document.createElement("details");

    // Ang built-in na na-edit ay mananatili ang orihinal na itsura (hindi "my-added")
    if (food.builtin) {
      card.className = "recipe builtin-recipe";
      card.dataset.builtinId = food.id;
    } else {
      card.className = "recipe my-added-recipe";
      card.dataset.customId = food.id;
    }

    // Hinahati ang ingredients sa bawat linya o kuwit
    const ingredientData = food.ingredients
      .split(/\n|,/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((name) => ({ name, key: getIngredientKey(name) }));

    card.dataset.ing = ingredientData.map((item) => item.key).join(" ");

    card.append(
      makeRecipeSummary(food),
      makeRecipeTags(ingredientData),
      makeRecipeSteps(food.procedure),
      makeActionButtons(food),
    );
    return card;
  }

  // ----- Built-in na recipes (yung nasa index.html) -----

  /** Binabasa ang datos ng built-in na recipe mula sa HTML. */
  function readBuiltin(el, id) {
    const img = $("summary img", el);
    const emoji = $("summary .emoji", el);
    return {
      id,
      builtin: true,
      name: $(".rinfo b", el).textContent.trim(),
      image: img ? img.getAttribute("src") : "",
      emoji: emoji ? emoji.textContent.trim() : "",
      ingredients: $$(".tag", el)
        .map((tag) => tag.textContent.trim())
        .join("\n"),
      procedure: $$("ol li", el)
        .map((li) => li.textContent.trim())
        .join("\n"),
    };
  }

  /** Sinusubukang ibalik ang tinanggal na built-in na recipe. */
  function restoreRecipe(id, original) {
    if (!confirm("Restore " + original.name + "?")) return;

    // DATABASE LATER: fetch() na PUT para ibalik ang recipe na ito sa PHP.
    const oldRemoved = [...builtinStore.removed];
    builtinStore.removed = builtinStore.removed.filter((item) => item !== id);

    if (!saveBuiltinStore()) {
      builtinStore.removed = oldRemoved;
      alert("Unable to restore recipe.");
      return;
    }

    // Ibalik ang kumpletong detalye (kasama ang edit kung meron)
    const food = {
      ...original,
      ...(builtinStore.edited[id] || {}),
      id: id,
      builtin: true,
    };
    recipeList.appendChild(createRecipeCard(food));

    showToast(original.name + " successfully restored!");
    renderRestorePanel();
    renderRecipes();
  }

  /** Permanenteng binubura ang built-in na recipe (hindi na maibabalik). */
  function deleteRecipePermanently(id, original) {
    const answer = confirm(
      "Permanently delete " +
        original.name +
        "?\n\nThis recipe cannot be restored anymore.",
    );
    if (!answer) return;

    // Alisin sa removed list at sa na-edit na bersyon
    builtinStore.removed = builtinStore.removed.filter((item) => item !== id);
    delete builtinStore.edited[id];

    // Alisin ang orihinal na kopya at ang saved details
    const savedOriginals = getBuiltinOriginals();
    delete savedOriginals[id];

    const savedDetails = getSavedRecipeDetails();
    delete savedDetails[makeKey(original.name)];

    // DATABASE LATER: fetch() na DELETE (permanent) papunta sa PHP.
    const saved =
      writeStorage(BUILTIN_KEY, builtinStore) &&
      writeStorage(BUILTIN_ORIGINAL_KEY, savedOriginals) &&
      writeStorage(RECIPE_MEMORY_KEY, savedDetails);

    if (!saved) {
      alert("Unable to delete recipe. Please try again.");
      return;
    }

    showToast(original.name + " permanently deleted!");
    renderRestorePanel();
  }

  /** Gumagawa ng isang row sa Restore list: pangalan + Restore at Delete Permanently button. */
  function makeRestoreRow(id, original) {
    const row = document.createElement("div");
    row.className = "restore-recipe-row";

    const name = document.createElement("span");
    name.className = "restore-recipe-name";
    name.textContent = original.name;

    const buttons = document.createElement("div");
    buttons.className = "restore-recipe-actions";
    buttons.append(
      makeButton("my-edit-recipe", "↩ Restore", () =>
        restoreRecipe(id, original),
      ),
      makeButton("my-delete-recipe", "🗑 Delete Permanently", () =>
        deleteRecipePermanently(id, original),
      ),
    );

    row.append(name, buttons);
    return row;
  }

  /** Ipinapakita ang Restore panel para sa mga tinanggal na built-in na recipe. */
  function renderRestorePanel() {
    let panel = document.getElementById("restoreBuiltinRecipes");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "restoreBuiltinRecipes";
      panel.className = "restore-builtin-recipes";
      recipeList.parentNode.insertBefore(panel, recipeList);
    }

    // Panatilihin kung bukas o sarado ang restore list
    const wasOpen = panel.dataset.open === "true";
    panel.replaceChildren();

    const originals = getBuiltinOriginals();
    const removedIds = builtinStore.removed.filter((id) => originals[id]);

    // Walang tinanggal na recipe = huwag ipakita ang panel
    if (removedIds.length === 0) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;

    const restoreList = document.createElement("div");
    restoreList.className = "restore-recipe-list";
    restoreList.hidden = !wasOpen;

    // Button na nagbubukas/nagsasara ng restore list (kapareho ng itsura ng Add Food button)
    const toggleRestoreButton = makeButton(
      toggleButton.className,
      wasOpen ? "− Close Restore List" : "+ Restore Removed Recipes",
      function () {
        restoreList.hidden = !restoreList.hidden;
        panel.dataset.open = String(!restoreList.hidden);
        toggleRestoreButton.textContent = restoreList.hidden
          ? "+ Restore Removed Recipes"
          : "− Close Restore List";
      },
    );

    panel.append(toggleRestoreButton, restoreList);
    removedIds.forEach((id) =>
      restoreList.appendChild(makeRestoreRow(id, originals[id])),
    );
  }

  /** Sa simula: sine-save ang orihinal na kopya ng bawat built-in na recipe, at inilalapat ang remove/edit. */
  function initBuiltinRecipes() {
    const originals = getBuiltinOriginals();

    $$("#recipeList .recipe:not(.my-added-recipe)").forEach((el) => {
      const id = makeKey($(".rinfo b", el).textContent);
      el.dataset.builtinId = id;

      // I-save ang orihinal na detalye bago tanggalin
      const base = readBuiltin(el, id);
      if (!originals[id]) originals[id] = base;

      if (builtinStore.removed.includes(id)) {
        el.remove();
        return;
      }

      const edit = builtinStore.edited[id];
      if (edit) {
        el.replaceWith(
          createRecipeCard({ ...base, ...edit, id: id, builtin: true }),
        );
      } else {
        el.appendChild(makeActionButtons(base));
      }
    });

    saveBuiltinOriginals(originals);
    renderRestorePanel();
  }

  /** Ipinapakita ang mga sariling recipe ng user sa Food Suggestions. */
  function displayMyRecipes() {
    // Tanggalin muna ang mga lumang custom card lang
    $$("#recipeList .my-added-recipe").forEach((card) => card.remove());

    myRecipes.forEach((food) => recipeList.appendChild(createRecipeCard(food)));

    // I-update ang availability ng ingredients at ranking
    renderRecipes();
  }

  // ----- Pag-save ng recipe (Add o Edit) -----

  /** Sine-save ang na-edit na built-in na recipe. True kung nagtagumpay. */
  function saveBuiltinEdit(recipe) {
    const oldStore = JSON.stringify(builtinStore);
    const id = editingRecipeId;

    builtinStore.edited[id] = {
      ...recipe,
      emoji: editingFood ? editingFood.emoji : "",
    };

    if (!saveBuiltinStore()) {
      Object.assign(builtinStore, JSON.parse(oldStore));
      alert("Storage is full. Please use a smaller image.");
      return false;
    }

    const el = findBuiltinEl(id);
    const card = createRecipeCard({
      id,
      builtin: true,
      ...builtinStore.edited[id],
    });
    if (el) el.replaceWith(card);
    else recipeList.appendChild(card);
    return true;
  }

  /** Sine-save ang sariling recipe (bago o na-edit). True kung nagtagumpay. */
  function saveCustomRecipe(recipe, wasEditing) {
    const oldRecipes = JSON.stringify(myRecipes);

    if (wasEditing) {
      const existing = myRecipes.find((item) => item.id === editingRecipeId);
      if (!existing) return false;
      Object.assign(existing, recipe);
    } else {
      myRecipes.push({ id: Date.now(), ...recipe });
    }

    if (!saveMyRecipes()) {
      myRecipes = JSON.parse(oldRecipes);
      alert("Storage is full. Please use a smaller image.");
      return false;
    }
    return true;
  }

  /** Kinukuha ang laman ng form, chine-check, at sine-save ang recipe (Add o Edit). */
  function saveRecipeFromForm() {
    const name = nameInput.value.trim();
    const previous = getSavedRecipeDetails()[makeKey(name)] || {};

    // Kung walang tinype, gamitin ang dating naka-save
    const image = imageInput.value.trim() || previous.image || "";
    const ingredients =
      ingredientsInput.value.trim() || previous.ingredients || "";
    const procedure = procedureInput.value.trim() || previous.procedure || "";

    // Ang built-in na may emoji (walang picture) ay puwedeng walang image.
    if (!name || !ingredients || !procedure || (!image && !editingBuiltin)) {
      saveRecipeDetails({ name, image, ingredients, procedure });
      alert("Please complete all fields.");
      return;
    }

    const wasEditing = editingRecipeId !== null;
    const recipe = { name, image, ingredients, procedure };

    // DATABASE LATER: fetch() na POST (bago) o PUT (edit) ng recipe papunta sa PHP.
    const saved = editingBuiltin
      ? saveBuiltinEdit(recipe)
      : saveCustomRecipe(recipe, wasEditing);
    if (!saved) return;

    alert(
      wasEditing
        ? "Recipe successfully updated!"
        : "Recipe successfully added!",
    );

    resetForm();
    setRecipeFormOpen(false);
    displayMyRecipes();
  }

  addButton.addEventListener("click", saveRecipeFromForm);

  // ----- Simula -----
  initBuiltinRecipes();
  displayMyRecipes();
})();
