

const SUPABASE_URL = "https://iddrerrvdymussgpjmtu.supabase.co";
const SUPABASE_KEY = "sb_publishable_7Fc_i3diXCYcoRrlXT5yYw_2F_hl74h";


const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let householdId = null;
let currentUser = null;
let currentPage = "week";

const $ = (id) => document.getElementById(id);

// Verbindungsstatus

function setStatus(message) {
  $("connection-status").textContent = message;
}

// Navigation

const pageTitles = {
  week: "Unsere Woche",
  recipes: "Unsere Rezepte",
  shopping: "Unser Einkauf",
  household: "Unser Haushalt"
};

function showPage(page) {
  currentPage = page;

  document.querySelectorAll(".page").forEach(section => {
    section.hidden = section.id !== "page-" + page;
  });

  document.querySelectorAll(".nav-button").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  $("page-title").textContent = pageTitles[page];
  window.scrollTo(0, 0);
}

document.querySelectorAll(".nav-button").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

// Persönlicher Zugangslink

async function connectHousehold() {
  setStatus("Verbindung wird hergestellt ...");

  try {
    const params = new URLSearchParams(
      window.location.hash.slice(1)
    );

    const token = params.get("zugang");

    let { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (!data.session) {
      if (!token) {
        setStatus("Bitte persönlichen Zugangslink öffnen.");
        return;
      }

      const result = await db.auth.signInAnonymously();

      if (result.error) throw result.error;

      data = result.data;
    }

    currentUser = data.session.user;

    if (token) {
      const result = await db.rpc("join_household", {
        p_token: token
      });

      if (result.error) throw result.error;

      householdId = result.data;

      history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    } else {
      const result = await db
        .from("household_members")
        .select("household_id")
        .eq("user_id", currentUser.id)
        .limit(1)
        .maybeSingle();

      if (result.error) throw result.error;

      householdId = result.data?.household_id;
    }

    if (!householdId) {
      setStatus("Bitte persönlichen Zugangslink öffnen.");
      return;
    }

    setStatus("Mit unserem Zuhause verbunden");

    await loadApp();

  } catch (error) {
    console.error(error);
    setStatus("Verbindung fehlgeschlagen: " + error.message);
  }
}

// App vorbereiten

async function loadApp() {
  showPage(currentPage);
}


// REZEPTBIBLIOTHEK

let recipes = [];

const foodCategories = [
  "Früchte und Gemüse",
  "Brot und Backwaren",
  "Käse",
  "Milchprodukte und Eier",
  "Fleisch und Fisch",
  "Teigwaren, Reis und Getreide",
  "Konserven und Vorratsprodukte",
  "Saucen, Gewürze und Backzutaten",
  "Getränke",
  "Haushalt und Drogerie",
  "Convenience-Produkte",
  "Tiefkühlprodukte",
  "Sonstiges"
];

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function openDialog(content) {
  $("dialog-content").innerHTML = content;
  if (!$("app-dialog").open) {
    $("app-dialog").showModal();
  }
}

function closeDialog() {
  $("app-dialog").close();
}

async function loadRecipes() {
  const { data, error } = await db
    .from("recipes")
    .select("*, ingredients(*)")
    .eq("household_id", householdId)
    .order("name");

  if (error) throw error;

  recipes = data || [];
  renderRecipes();
}


function getRecipeGroup(recipe) {
  const category = String(
    recipe.category || ""
  ).trim().toLowerCase();

  if (category === "apéro" || category === "apero") {
    return "Apéro";
  }

  if (category === "sonstiges") {
    return "Sonstiges";
  }

  return "Hauptgang";
}

function renderRecipes() {
  const search = $("recipe-search")
    .value.toLowerCase().trim();

  const filtered = recipes.filter(recipe =>
    recipe.name.toLowerCase().includes(search)
  );

  const groups = [
    "Hauptgang",
    "Apéro",
    "Sonstiges"
  ];

  $("recipe-list").innerHTML = groups.map(group => {
    const items = filtered.filter(recipe =>
      getRecipeGroup(recipe) === group
    );

    return `
      <h2>${group}</h2>

      ${items.length
        ? items.map(recipe => `
          <div class="recipe-card"
            onclick="viewRecipe('${recipe.id}')">

            <h3>${escapeHtml(recipe.name)}</h3>

            <p class="muted">
              ${recipe.servings} Portionen
              ${recipe.preparation_minutes
                ? " · " + recipe.preparation_minutes + " Min."
                : ""}
            </p>

          </div>
        `).join("")
        : '<p class="muted">Keine Rezepte vorhanden.</p>'
      }
    `;
  }).join("");
}


// Zutatenfelder

function ingredientRow(ingredient = {}) {
  return `
    <div class="ingredient-row card">

      <label>Zutat</label>
      <input class="ingredient-name"
        value="${escapeHtml(ingredient.name)}"
        placeholder="z. B. Tomaten" required>

      <label>Menge</label>
      <input class="ingredient-quantity"
        type="number" min="0.001" step="any"
        value="${ingredient.quantity ?? ""}" required>

      <label>Einheit</label>
      <input class="ingredient-unit"
        value="${escapeHtml(ingredient.unit)}"
        placeholder="g, ml, Stück, EL ..." required>

      <label>Einkaufsabteilung</label>
      <select class="ingredient-category">
        ${foodCategories.map(category => `
          <option
            ${category === (ingredient.category || "Sonstiges")
              ? "selected" : ""}>
            ${escapeHtml(category)}
          </option>
        `).join("")}
      </select>

      <button type="button" class="danger-button"
        onclick="this.closest('.ingredient-row').remove()">
        Zutat entfernen
      </button>

    </div>
  `;
}

// Rezept erstellen oder bearbeiten

function editRecipe(id = null) {
  const recipe = recipes.find(r => r.id === id) || {};

  openDialog(`
    <h2>${id ? "Rezept bearbeiten" : "Neues Rezept"}</h2>

    <form id="recipe-form">

      <label>Rezeptname</label>
      <input id="recipe-name"
        value="${escapeHtml(recipe.name)}" required>

      <label>Kurzbeschreibung</label>
      <textarea id="recipe-description">${escapeHtml(
        recipe.description
      )}</textarea>

      <label>Portionen</label>
      <input id="recipe-servings" type="number"
        min="1" step="1"
        value="${recipe.servings || 2}" required>

      <label>Zubereitungszeit in Minuten</label>
      <input id="recipe-time" type="number"
        min="1" step="1"
        value="${recipe.preparation_minutes || ""}">

<label>Kategorie</label>
<select id="recipe-category">
  ${["Hauptgang", "Apéro", "Sonstiges"]
    .map(category => `
      <option value="${category}"
        ${category === getRecipeGroup(recipe)
          ? "selected" : ""}>
        ${category}
      </option>
    `).join("")}
</select>

      <h2>Zutaten</h2>

      <div id="ingredient-fields">
        ${(recipe.ingredients || [])
          .map(ingredientRow).join("")}
      </div>

      <button type="button" class="secondary-button"
        onclick="addIngredientField()">
        + Zutat hinzufügen
      </button>

      <label>Zubereitung</label>
      <textarea id="recipe-instructions"
        rows="8">${escapeHtml(recipe.instructions)}</textarea>

      <button type="submit" class="primary-button">
        Rezept speichern
      </button>

      <button type="button" class="secondary-button"
        onclick="closeDialog()">
        Abbrechen
      </button>

    </form>
  `);

  $("recipe-form").addEventListener("submit", event => {
    event.preventDefault();
    saveRecipe(id);
  });
}

function addIngredientField() {
  $("ingredient-fields").insertAdjacentHTML(
    "beforeend",
    ingredientRow()
  );
}

// Rezept speichern

async function saveRecipe(id) {
  const submitButton = $("recipe-form")
    .querySelector('[type="submit"]');

  submitButton.disabled = true;

  try {
    if (!householdId) {
      throw new Error("Kein Haushaltszugang vorhanden.");
    }

    const recipe = {
      household_id: householdId,
      name: $("recipe-name").value.trim(),
      description: $("recipe-description").value.trim(),
      servings: Number($("recipe-servings").value),
      preparation_minutes:
        Number($("recipe-time").value) || null,
      category: $("recipe-category").value.trim(),
      instructions: $("recipe-instructions").value.trim()
    };

    const ingredients = Array.from(
      document.querySelectorAll(".ingredient-row")
    ).map(row => ({
      name: row.querySelector(".ingredient-name").value.trim(),
      quantity: Number(
        row.querySelector(".ingredient-quantity").value
      ),
      unit: row.querySelector(".ingredient-unit").value.trim(),
      category: row.querySelector(".ingredient-category").value
    }));

    if (!recipe.name || ingredients.some(i =>
      !i.name || !i.unit || !(i.quantity > 0)
    )) {
      throw new Error("Bitte alle Pflichtfelder ausfüllen.");
    }

    const { error } = await db.rpc("save_recipe", {
      p_recipe_id: id,
      p_recipe: recipe,
      p_ingredients: ingredients
    });

    if (error) throw error;

    closeDialog();
    await loadRecipes();

  } catch (error) {
    alert("Speichern fehlgeschlagen: " + error.message);
  } finally {
    submitButton.disabled = false;
  }
}

// Rezept anzeigen

function viewRecipe(id) {
  const recipe = recipes.find(r => r.id === id);

  if (!recipe) return;

  openDialog(`
    <h2>${escapeHtml(recipe.name)}</h2>

    <p>${escapeHtml(recipe.description)}</p>

    <p class="muted">
      ${recipe.preparation_minutes
        ? recipe.preparation_minutes + " Minuten"
        : ""}
    </p>

    <label>Anzahl Portionen</label>

    <input type="number" min="1" step="1"
      id="view-servings" value="${recipe.servings}"
      oninput="scaleIngredients('${id}')">

    <h2>Zutaten</h2>
    <div id="scaled-ingredients"></div>

    <h2>Zubereitung</h2>
    <p style="white-space: pre-wrap">${escapeHtml(
      recipe.instructions
    )}</p>

    <div class="actions">

      <button class="secondary-button"
        onclick="editRecipe('${id}')">
        Bearbeiten
      </button>

      <button class="danger-button"
        onclick="deleteRecipe('${id}')">
        Löschen
      </button>

      <button class="secondary-button"
        onclick="closeDialog()">
        Schliessen
      </button>

    </div>
  `);

  scaleIngredients(id);
}

function scaleIngredients(id) {
  const recipe = recipes.find(r => r.id === id);
  const portions = Math.max(
    1, Number($("view-servings").value) || 1
  );

  const factor = portions / recipe.servings;

  $("scaled-ingredients").innerHTML =
    (recipe.ingredients || []).map(ingredient => `
      <div class="card">
        ${new Intl.NumberFormat("de-CH", {
          maximumFractionDigits: 3
        }).format(ingredient.quantity * factor)}
        ${escapeHtml(ingredient.unit)}
        ${escapeHtml(ingredient.name)}
      </div>
    `).join("");
}

// Rezept löschen

async function deleteRecipe(id) {
  if (!confirm(
    "Rezept wirklich löschen? Es wird auch aus " +
    "zugehörigen Menüplanungen entfernt."
  )) return;

  const { error } = await db
    .from("recipes")
    .delete()
    .eq("household_id", householdId)
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  closeDialog();
  await loadRecipes();
}

// Rezeptbibliothek aktivieren

$("recipe-search").addEventListener(
  "input", renderRecipes
);

$("add-recipe").addEventListener(
  "click", () => editRecipe()
);

loadApp = async function () {
  showPage(currentPage);
  await loadRecipes();
};


// WOCHENPLANER

let weekOffset = 0;
let plannedMeals = [];

function dateString(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function getWeekStart() {
  const date = new Date();
  date.setHours(12, 0, 0, 0);

  const day = date.getDay();
  const difference = day === 0 ? -6 : 1 - day;

  date.setDate(
    date.getDate() + difference + weekOffset * 7
  );

  return date;
}

function getWeekDays() {
  const start = getWeekStart();

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

async function loadWeek() {
  const days = getWeekDays();

  const { data, error } = await db
    .from("meal_plan")
    .select("*")
    .eq("household_id", householdId)
    .gte("meal_date", dateString(days[0]))
    .lte("meal_date", dateString(days[6]))
    .order("sort_order");

  if (error) throw error;

  plannedMeals = data || [];

  renderWeek();
}

function renderWeek() {
  const days = getWeekDays();

  const format = date =>
    date.toLocaleDateString("de-CH", {
      day: "numeric",
      month: "short"
    });

  $("week-label").textContent =
    format(days[0]) + " bis " + format(days[6]);

  $("week-calendar").innerHTML = days.map(date => {
    const key = dateString(date);

    const meals = plannedMeals.filter(
      meal => meal.meal_date === key
    );

    return `
      <div class="day-card
        ${key === dateString(new Date()) ? "today" : ""}">

        <div class="day-date">
          ${date.getDate()}
        </div>

        <div class="day-content">

          <div class="row space-between">
            <span class="day-name">
              ${date.toLocaleDateString("de-CH", {
                weekday: "long"
              })}
            </span>

            <button class="icon-button"
              onclick="addMeal('${key}')">
              +
            </button>
          </div>

          ${meals.length ? meals.map(meal => {
            const recipe = recipes.find(
              r => r.id === meal.recipe_id
            );

            return `
              <div class="meal-item">

                <div>
                  <button class="secondary-button"
                    onclick="viewRecipe('${meal.recipe_id}')">
                    ${escapeHtml(recipe?.name || "Rezept")}
                  </button>

                  <p class="muted">
                    ${meal.servings} Portionen
                  </p>
                </div>

                <button class="icon-button"
                  onclick="editMeal('${meal.id}')">
                  ⋯
                </button>

              </div>
            `;
          }).join("") :
          '<p class="muted">Noch nichts geplant</p>'}

        </div>
      </div>
    `;
  }).join("");
}

// Mahlzeit hinzufügen

function addMeal(date) {
  if (!recipes.length) {
    alert("Erstelle zuerst ein Rezept.");
    showPage("recipes");
    return;
  }

  openDialog(`
    <h2>Mahlzeit hinzufügen</h2>

    <form id="meal-form">

      <label>Rezept</label>
      <select id="meal-recipe">
        ${recipes.map(recipe => `
          <option value="${recipe.id}">
            ${escapeHtml(recipe.name)}
          </option>
        `).join("")}
      </select>

      <label>Datum</label>
      <input id="meal-date" type="date"
        value="${date}" required>

      <label>Portionen</label>
      <input id="meal-servings" type="number"
        min="1" step="1" value="2" required>

      <button class="primary-button" type="submit">
        Hinzufügen
      </button>

      <button class="secondary-button" type="button"
        onclick="closeDialog()">
        Abbrechen
      </button>

    </form>
  `);

  $("meal-form").onsubmit = async event => {
    event.preventDefault();

    const button = event.target.querySelector(
      '[type="submit"]'
    );

    button.disabled = true;

    try {
      const { error } = await db
        .from("meal_plan")
        .insert({
          household_id: householdId,
          recipe_id: $("meal-recipe").value,
          meal_date: $("meal-date").value,
          servings: Number($("meal-servings").value)
        });

      if (error) throw error;

      closeDialog();
      await loadWeek();

    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
}

// Mahlzeit bearbeiten oder verschieben

function editMeal(id) {
  const meal = plannedMeals.find(m => m.id === id);

  if (!meal) return;

  openDialog(`
    <h2>Mahlzeit bearbeiten</h2>

    <form id="edit-meal-form">

      <label>Datum ändern</label>
      <input id="new-meal-date" type="date"
        value="${meal.meal_date}" required>

      <label>Portionen</label>
      <input id="new-meal-servings" type="number"
        min="1" step="1"
        value="${meal.servings}" required>

      <button class="primary-button" type="submit">
        Änderungen speichern
      </button>

      <button class="danger-button" type="button"
        onclick="removeMeal('${id}')">
        Aus Wochenplan entfernen
      </button>

      <button class="secondary-button" type="button"
        onclick="closeDialog()">
        Abbrechen
      </button>

    </form>
  `);

  $("edit-meal-form").onsubmit = async event => {
    event.preventDefault();

    const { error } = await db
      .from("meal_plan")
      .update({
        meal_date: $("new-meal-date").value,
        servings: Number(
          $("new-meal-servings").value
        )
      })
      .eq("household_id", householdId)
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    closeDialog();
    await loadWeek();
  };
}

async function removeMeal(id) {
  if (!confirm("Mahlzeit aus dem Wochenplan entfernen?")) {
    return;
  }

  const { error } = await db
    .from("meal_plan")
    .delete()
    .eq("household_id", householdId)
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  closeDialog();
  await loadWeek();
}

// Zwischen Wochen wechseln

$("previous-week").onclick = async () => {
  weekOffset--;
  await loadWeek();
};

$("next-week").onclick = async () => {
  weekOffset++;
  await loadWeek();
};

// App laden

loadApp = async function () {
  showPage(currentPage);
  await loadRecipes();
  await loadWeek();
};


// WOCHENMENÜS

let weeklyMenus = [];

async function loadWeeklyMenus() {
  const { data, error } = await db
    .from("weekly_menus")
    .select("*, weekly_menu_items(*)")
    .eq("household_id", householdId)
    .order("name");

  if (error) throw error;

  weeklyMenus = data || [];
}

function chooseWeeklyMenu() {
  openDialog(`
    <h2>Wochenmenüs</h2>

    <button class="primary-button"
      onclick="saveWeekAsMenu()">
      + Aktuelle Woche als Vorlage speichern
    </button>

    ${weeklyMenus.length
      ? weeklyMenus.map(menu => `
        <div class="card">

          <h3>${escapeHtml(menu.name)}</h3>

          <p class="muted">
            ${menu.weekly_menu_items.length} Mahlzeiten
          </p>

          <div class="actions">

            <button class="secondary-button"
              onclick="applyWeeklyMenu('${menu.id}')">
              Übernehmen
            </button>

            <button class="danger-button"
              onclick="deleteWeeklyMenu('${menu.id}')">
              Löschen
            </button>

          </div>
        </div>
      `).join("")
      : '<p class="muted">Noch keine Vorlagen vorhanden.</p>'
    }

    <button class="secondary-button"
      onclick="closeDialog()">
      Schliessen
    </button>
  `);
}

// Aktuelle Woche als Vorlage speichern

function saveWeekAsMenu() {
  if (!plannedMeals.length) {
    alert("Plane zuerst einige Mahlzeiten ein.");
    return;
  }

  openDialog(`
    <h2>Wochenmenü speichern</h2>

    <form id="menu-form">

      <label>Name des Wochenmenüs</label>
      <input id="menu-name"
        placeholder="z. B. Schnelle Alltagsküche"
        required>

      <label>Beschreibung</label>
      <textarea id="menu-description"></textarea>

      <button class="primary-button" type="submit">
        Vorlage speichern
      </button>

      <button class="secondary-button" type="button"
        onclick="chooseWeeklyMenu()">
        Abbrechen
      </button>

    </form>
  `);

  $("menu-form").onsubmit = async event => {
    event.preventDefault();

    const button = event.target.querySelector(
      '[type="submit"]'
    );

    button.disabled = true;

    try {
      const name = $("menu-name").value.trim();

      if (!name) {
        throw new Error("Bitte einen Namen eingeben.");
      }

      const { data: menu, error } = await db
        .from("weekly_menus")
        .insert({
          household_id: householdId,
          name,
          description: $("menu-description").value.trim()
        })
        .select()
        .single();

      if (error) throw error;

      const days = getWeekDays().map(dateString);

      const items = plannedMeals.map(meal => ({
        household_id: householdId,
        weekly_menu_id: menu.id,
        recipe_id: meal.recipe_id,
        weekday: days.indexOf(meal.meal_date) + 1,
        servings: meal.servings
      }));

      const result = await db
        .from("weekly_menu_items")
        .insert(items);

      if (result.error) {
        await db.from("weekly_menus")
          .delete()
          .eq("household_id", householdId)
          .eq("id", menu.id);

        throw result.error;
      }

      await loadWeeklyMenus();
      chooseWeeklyMenu();

    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
}

// Wochenmenü übernehmen

function applyWeeklyMenu(id) {
  const menu = weeklyMenus.find(m => m.id === id);

  if (!menu) return;

  const days = getWeekDays();

  openDialog(`
    <h2>${escapeHtml(menu.name)}</h2>

    <p>${escapeHtml(menu.description)}</p>

    ${days.map((date, index) => `
      <div class="card">
        <strong>
          ${date.toLocaleDateString("de-CH", {
            weekday: "long"
          })}
        </strong>

        ${menu.weekly_menu_items
          .filter(item => item.weekday === index + 1)
          .map(item => `
            <p>
              ${escapeHtml(
                recipes.find(r => r.id === item.recipe_id)
                  ?.name || "Rezept"
              )}
            </p>
          `).join("")}
      </div>
    `).join("")}

    <button class="primary-button"
      onclick="insertWeeklyMenu('${id}', false)">
      Zu bestehender Planung hinzufügen
    </button>

    <button class="secondary-button"
      onclick="insertWeeklyMenu('${id}', true)">
      Bestehende Wochenplanung ersetzen
    </button>

    <button class="secondary-button"
      onclick="chooseWeeklyMenu()">
      Zurück
    </button>
  `);
}

let applyingMenu = false;

async function insertWeeklyMenu(id, replace) {
  if (applyingMenu) return;

  if (replace && !confirm(
    "Bestehende Mahlzeiten dieser Woche ersetzen?"
  )) return;

  applyingMenu = true;

  try {
    const { error } = await db.rpc("apply_weekly_menu", {
      p_household_id: householdId,
      p_menu_id: id,
      p_week_start: dateString(getWeekStart()),
      p_replace: replace
    });

    if (error) throw error;

    closeDialog();
    await loadWeek();

  } catch (error) {
    alert(error.message);
  } finally {
    applyingMenu = false;
  }
}

// Vorlage löschen

async function deleteWeeklyMenu(id) {
  if (!confirm("Diese Vorlage wirklich löschen?")) {
    return;
  }

  const { error } = await db
    .from("weekly_menus")
    .delete()
    .eq("household_id", householdId)
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadWeeklyMenus();
  chooseWeeklyMenu();
}

// Wochenmenüs aktivieren

$("choose-menu").onclick = chooseWeeklyMenu;

loadApp = async function () {
  showPage(currentPage);
  await loadRecipes();
  await loadWeek();
  await loadWeeklyMenus();
};


// AUTOMATISCHE EINKAUFSLISTE

let shoppingItems = [];
let shoppingCategories = [];

function normalizeUnit(quantity, unit) {
  unit = unit.trim().toLowerCase();

  if (unit === "kg") {
    return { quantity: quantity * 1000, unit: "g" };
  }

  if (unit === "l" || unit === "liter") {
    return { quantity: quantity * 1000, unit: "ml" };
  }

  if (unit === "dl") {
    return { quantity: quantity * 100, unit: "ml" };
  }

  if (unit === "stück" || unit === "stk.") {
    unit = "Stück";
  }

  return { quantity, unit };
}

async function loadShoppingCategories() {
  const { data, error } = await db
    .from("shopping_categories")
    .select("*")
    .order("sort_order");

  if (error) throw error;

  shoppingCategories = data || [];
}

// Einkaufsliste laden

async function loadShopping() {
  const weekStart = dateString(getWeekStart());

  const { data, error } = await db
    .from("shopping_items")
    .select("*")
    .eq("household_id", householdId)

.or(`week_start.eq.${weekStart},and(source.eq.manual,checked.eq.false)`);


  if (error) throw error;

  shoppingItems = data || [];

  renderShopping();
}

// Automatische Zutatenberechnung

async function syncShopping() {
  const { error } = await db.rpc(
    "sync_shopping_list",
    {
      p_household_id: householdId,
      p_week_start: dateString(getWeekStart())
    }
  );

  if (error) throw error;

  await loadShopping();
}

function formatQuantity(quantity, unit) {
  if (quantity == null) return unit || "";

  if (unit === "g" && quantity >= 1000) {
    quantity /= 1000;
    unit = "kg";
  }

  if (unit === "ml" && quantity >= 1000) {
    quantity /= 1000;
    unit = "l";
  }

  return new Intl.NumberFormat("de-CH", {
    maximumFractionDigits: 3
  }).format(quantity) + " " + (unit || "");
}

// Einkaufsliste anzeigen

function renderShopping() {
  const total = shoppingItems.length;

  const checked = shoppingItems.filter(
    item => item.checked
  ).length;

  const progress = total
    ? checked / total * 100
    : 0;

  $("shopping-week-label").textContent =
    $("week-label").textContent;

  $("shopping-progress").innerHTML = `
    <p class="muted">
      ${checked} von ${total} Produkten eingekauft
    </p>

    <div class="progress-track">
      <div class="progress-fill"
        style="width:${progress}%">
      </div>
    </div>
  `;

  $("shopping-list").innerHTML =
    shoppingCategories.map(category => {

      const items = shoppingItems.filter(item =>
        item.category_id === category.id ||
        (!item.category_id &&
          category.name === "Sonstiges")
      );

      if (!items.length) return "";

      items.sort((a, b) =>
        Number(a.checked) - Number(b.checked) ||
        a.name.localeCompare(b.name, "de-CH")
      );

      return `
        <div class="shopping-category">

          <h2>${escapeHtml(category.name)}</h2>

          ${items.map(item => `
            <div class="shopping-item
              ${item.checked ? "checked" : ""}">

              <input type="checkbox"
                aria-label="${escapeHtml(item.name)}"
                ${item.checked ? "checked" : ""}
                onchange="checkShoppingItem(
                  '${item.id}', this.checked
                )">

              <div class="item-name">
                ${escapeHtml(formatQuantity(
                  item.quantity, item.unit
                ))}
                ${escapeHtml(item.name)}
              </div>

              ${item.source === "manual" ? `
                <button class="icon-button"
                  onclick="editShoppingItem('${item.id}')">
                  ⋯
                </button>
              ` : ""}

            </div>
          `).join("")}

        </div>
      `;
    }).join("") ||
    '<div class="empty-state">Deine Einkaufsliste ist leer.</div>';

  $("shopping-summary").innerHTML = `
    <div class="card">
      <p>${total - checked} offene Produkte</p>
      <p class="muted">
        ${checked} von ${total} eingekauft
      </p>

      <div class="progress-track">
        <div class="progress-fill"
          style="width:${progress}%">
        </div>
      </div>

      <button class="secondary-button"
        onclick="showPage('shopping')">
        Einkaufsliste öffnen
      </button>
    </div>
  `;
}

// Produkte abhaken

async function checkShoppingItem(id, checked) {
  const { error } = await db
    .from("shopping_items")

.update({
  ...(checked && shoppingItems.find(
    item => item.id === id
  )?.source === "manual"
    ? { week_start: dateString(getWeekStart()) }
    : {}),
  checked,

      checked_at: checked
        ? new Date().toISOString()
        : null,
      checked_by: checked
        ? currentUser.id
        : null
    })
    .eq("household_id", householdId)
    .eq("id", id);

  if (error) {
    alert(error.message);
  }

  await loadShopping();
}

// Eigene Produkte hinzufügen oder bearbeiten

function editShoppingItem(id = null) {
  const item = shoppingItems.find(
    i => i.id === id && i.source === "manual"
  ) || {};

  openDialog(`
    <h2>${id ? "Produkt bearbeiten" : "Produkt hinzufügen"}</h2>

    <form id="shopping-form">

      <label>Produkt</label>
      <input id="shopping-name"
        value="${escapeHtml(item.name)}"
        placeholder="z. B. Hafermilch" required>

      <label>Menge (optional)</label>
      <input id="shopping-quantity"
        type="number" min="0.001" step="any"
        value="${item.quantity ?? ""}">

      <label>Einheit (optional)</label>
      <input id="shopping-unit"
        value="${escapeHtml(item.unit)}"
        placeholder="g, ml, Stück ...">

      <label>Einkaufsabteilung</label>
      <select id="shopping-category">
        ${shoppingCategories.map(category => `
          <option value="${category.id}"
            ${category.id === item.category_id
              ? "selected" : ""}>
            ${escapeHtml(category.name)}
          </option>
        `).join("")}
      </select>

      <button class="primary-button" type="submit">
        Speichern
      </button>

      ${id ? `
        <button class="danger-button" type="button"
          onclick="deleteShoppingItem('${id}')">
          Produkt löschen
        </button>
      ` : ""}

      <button class="secondary-button" type="button"
        onclick="closeDialog()">
        Abbrechen
      </button>

    </form>
  `);

  $("shopping-form").onsubmit = async event => {
    event.preventDefault();

    const button = event.target.querySelector(
      '[type="submit"]'
    );

    button.disabled = true;

    try {
      const name = $("shopping-name").value.trim();

      if (!name) {
        throw new Error("Bitte Produktnamen eingeben.");
      }

      const itemData = {
        name,
        quantity:
          Number($("shopping-quantity").value) || null,
        unit: $("shopping-unit").value.trim(),
        category_id:
          Number($("shopping-category").value)
      };

      let result;

      if (id) {
        result = await db
          .from("shopping_items")
          .update(itemData)
          .eq("household_id", householdId)
          .eq("source", "manual")
          .eq("id", id);
      } else {
        result = await db
          .from("shopping_items")
          .insert({
            ...itemData,
            household_id: householdId,
            week_start: dateString(getWeekStart()),
            source: "manual"
          });
      }

      if (result.error) throw result.error;

      closeDialog();
      await loadShopping();

    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
}

// Eigenes Produkt löschen

async function deleteShoppingItem(id) {
  if (!confirm("Produkt wirklich löschen?")) return;

  const { error } = await db
    .from("shopping_items")
    .delete()
    .eq("household_id", householdId)
    .eq("source", "manual")
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  closeDialog();
  await loadShopping();
}

// Einkaufsliste mit Wochenplanung verbinden

const originalLoadWeek = loadWeek;

loadWeek = async function () {
  await originalLoadWeek();
  await syncShopping();
};

$("add-shopping-item").onclick = () =>
  editShoppingItem();

loadApp = async function () {
  showPage(currentPage);
  await loadShoppingCategories();
  await loadRecipes();
  await loadWeek();
  await loadWeeklyMenus();
};


// HAUSHALTSPLANER

let householdTasks = [];

function repeatLabel(task) {
  const n = task.repeat_every;

  if (task.repeat_unit === "none") {
    return "Einmalig";
  }

  const labels = {
    day: ["Täglich", `Alle ${n} Tage`],
    week: ["Wöchentlich", `Alle ${n} Wochen`],
    month: ["Monatlich", `Alle ${n} Monate`],
    year: ["Jährlich", `Alle ${n} Jahre`]
  };

  return labels[task.repeat_unit]?.[
    n === 1 ? 0 : 1
  ] || "";
}


function formatTaskDate(value) {
  const date = new Date(value + "T12:00:00");

  const weekday = date.toLocaleDateString("de-CH", {
    weekday: "long"
  });

  const formattedDate = date.toLocaleDateString("de-CH", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  return weekday + ", " + formattedDate;
}

async function loadTasks() {
  const { data, error } = await db
    .from("household_tasks")
    .select("*")
    .eq("household_id", householdId)
    .order("next_due");

  if (error) throw error;

  householdTasks = data || [];

  renderTasks();
}

function taskCard(task) {
  const today = dateString(new Date());

  return `
    <div class="task-card
      ${task.active && task.next_due < today
        ? "overdue" : ""}
      ${!task.active ? "completed" : ""}">

      <div class="row">

        ${task.active ? `
          <input type="checkbox"
            aria-label="Aufgabe erledigen"
            onchange="completeTask('${task.id}', this)">
        ` : "✓"}

        <div class="task-content">

          <strong>${escapeHtml(task.name)}</strong>

${task.responsible_person ? `
  <p style="color: #69866B; font-size: 13px;">
    Zuständig: ${escapeHtml(task.responsible_person)}
  </p>
` : ""}

          <p class="muted">
            ${escapeHtml(repeatLabel(task))}
          </p>

          <p class="muted">
            ${task.active
              ? formatTaskDate(task.next_due)
              : "Erledigt"}
          </p>

          ${task.description ? `
            <p>${escapeHtml(task.description)}</p>
          ` : ""}

        </div>

        <button class="icon-button"
          onclick="editTask('${task.id}')">
          ⋯
        </button>

      </div>

    </div>
  `;
}

function compactTaskCard(task) {
  const date = new Date(task.next_due + "T12:00:00");

  const weekdays = [
    "So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"
  ];

  const shortDate =
    weekdays[date.getDay()] + " " +
    String(date.getDate()).padStart(2, "0") + "." +
    String(date.getMonth() + 1).padStart(2, "0");

  return `
    <div class="card row" style="padding: 10px 12px;">

      <input type="checkbox"
        aria-label="Aufgabe erledigen"
        onchange="completeTask('${task.id}', this)">

      <span class="muted"
        style="white-space: nowrap;">
        ${shortDate}
      </span>

      <span style="flex: 1;">
        ${escapeHtml(task.name)}
      </span>

      <button class="icon-button"
        onclick="editTask('${task.id}')">
        ⋯
      </button>

    </div>
  `;
}

function renderTasks() {
  const today = dateString(new Date());

  const active = householdTasks.filter(
    task => task.active
  );

  const overdue = active.filter(
    task => task.next_due < today
  );

  const current = active.filter(
    task => task.next_due === today
  );

  const upcoming = active.filter(
    task => task.next_due > today
  );

  const days = getWeekDays();
  const start = dateString(days[0]);
  const end = dateString(days[6]);

  const weekly = active.filter(task =>
    task.next_due >= start &&
    task.next_due <= end
  );

  const weeklyVisible = active.filter(task =>
    weekly.includes(task) ||
    (weekOffset === 0 && task.next_due < today)
  );

  const sections = [
    ["overdue-tasks", overdue],
    ["current-tasks", current],
    ["upcoming-tasks", upcoming],
    ["all-tasks", householdTasks],
    ["weekly-tasks", weeklyVisible]
  ];

  sections.forEach(([id, tasks]) => {
    $(id).innerHTML = tasks.length

? tasks.map(task =>
    id === "weekly-tasks"
      ? compactTaskCard(task)
      : taskCard(task)
  ).join("")

      : '<p class="muted">Keine Aufgaben</p>';
  });
}

// Aufgaben erstellen und bearbeiten

function editTask(id = null) {
  const task = householdTasks.find(
    t => t.id === id
  ) || {};

  const units = [
    ["none", "Einmalig"],
    ["day", "Tage"],
    ["week", "Wochen"],
    ["month", "Monate"],
    ["year", "Jahre"]
  ];

  openDialog(`
    <h2>${id
      ? "Aufgabe bearbeiten"
      : "Neue Haushaltsaufgabe"}</h2>

    <form id="task-form">

      <label>Aufgabe</label>
      <input id="task-name"
        value="${escapeHtml(task.name)}"
        placeholder="z. B. Bettwäsche wechseln"
        required>

      <label>Beschreibung (optional)</label>
      <textarea id="task-description">${escapeHtml(
        task.description
      )}</textarea>

      <label>Kategorie</label>
      <input id="task-category"
        value="${escapeHtml(
          task.category || "Allgemein"
        )}">

<label>Zuständig</label>
<input id="task-responsible"
  value="${escapeHtml(task.responsible_person)}"
  placeholder="Name oder Beide">

      <label>Nächste Fälligkeit</label>
      <input id="task-due" type="date"
        value="${task.next_due ||
          dateString(new Date())}"
        required>

      <label>Wiederholung</label>
      <select id="task-repeat-unit"
        onchange="updateTaskInterval()">

        ${units.map(([value, label]) => `
          <option value="${value}"
            ${value === (task.repeat_unit || "week")
              ? "selected" : ""}>
            ${label}
          </option>
        `).join("")}

      </select>

      <div id="task-interval-field">
        <label>Wiederholen alle</label>
        <input id="task-repeat-every"
          type="number" min="1" step="1"
          value="${task.repeat_every || 1}"
          required>
      </div>

      <label>
        <input id="task-active" type="checkbox"
          ${task.active !== false ? "checked" : ""}>
        Aufgabe aktiv
      </label>

      <button class="primary-button" type="submit">
        Speichern
      </button>

      ${id ? `
        <button class="secondary-button"
          type="button"
          onclick="postponeTask('${id}')">
          Aufgabe verschieben
        </button>

        <button class="danger-button"
          type="button"
          onclick="deleteTask('${id}')">
          Aufgabe löschen
        </button>
      ` : ""}

      <button class="secondary-button"
        type="button"
        onclick="closeDialog()">
        Abbrechen
      </button>

    </form>
  `);

  updateTaskInterval();

  $("task-form").onsubmit = async event => {
    event.preventDefault();

    const button = event.target.querySelector(
      '[type="submit"]'
    );

    button.disabled = true;

    try {
      const name = $("task-name").value.trim();

      if (!name) {
        throw new Error("Bitte Aufgabe eingeben.");
      }

      const taskData = {
        
responsible_person: $("task-responsible").value.trim(),

        name,
        description:
          $("task-description").value.trim(),
        category:
          $("task-category").value.trim()
          || "Allgemein",
        next_due: $("task-due").value,
        repeat_unit: $("task-repeat-unit").value,
        repeat_every:
          Number($("task-repeat-every").value) || 1,
        active: $("task-active").checked
      };

      let result;

      if (id) {
        result = await db
          .from("household_tasks")
          .update(taskData)
          .eq("household_id", householdId)
          .eq("id", id);
      } else {
        result = await db
          .from("household_tasks")
          .insert({
            ...taskData,
            household_id: householdId
          });
      }

      if (result.error) throw result.error;

      closeDialog();
      await loadTasks();

    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
}

function updateTaskInterval() {
  $("task-interval-field").hidden =
    $("task-repeat-unit").value === "none";
}

// Aufgabe erledigen

async function completeTask(id, checkbox) {
  if (!checkbox.checked) return;

  checkbox.disabled = true;

  const task = householdTasks.find(
    t => t.id === id
  );

  if (!task) {
    checkbox.checked = false;
    checkbox.disabled = false;
    return;
  }

  try {
    const { error } = await db.rpc(
      "complete_household_task",
      {
        p_household_id: householdId,
        p_task_id: id,
        p_due_date: task.next_due,
        p_completed_date: dateString(new Date())
      }
    );

    if (error) throw error;

    await loadTasks();

  } catch (error) {
    alert(error.message);
    checkbox.checked = false;
    checkbox.disabled = false;
  }
}

// Aufgabe verschieben

function postponeTask(id) {
  const task = householdTasks.find(
    t => t.id === id
  );

  if (!task) return;

  openDialog(`
    <h2>Aufgabe verschieben</h2>

    <p>${escapeHtml(task.name)}</p>

    <form id="postpone-form">

      <label>Neues Fälligkeitsdatum</label>
      <input id="postpone-date" type="date"
        value="${task.next_due}" required>

      <button class="primary-button" type="submit">
        Verschieben
      </button>

      <button class="secondary-button"
        type="button"
        onclick="editTask('${id}')">
        Zurück
      </button>

    </form>
  `);

  $("postpone-form").onsubmit = async event => {
    event.preventDefault();

    const { error } = await db
      .from("household_tasks")
      .update({
        next_due: $("postpone-date").value
      })
      .eq("household_id", householdId)
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    closeDialog();
    await loadTasks();
  };
}

// Aufgabe löschen

async function deleteTask(id) {
  if (!confirm("Aufgabe wirklich löschen?")) {
    return;
  }

  const { error } = await db
    .from("household_tasks")
    .delete()
    .eq("household_id", householdId)
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  closeDialog();
  await loadTasks();
}

// Haushaltsplaner aktivieren

$("add-task").onclick = () => editTask();

const loadWeekWithShopping = loadWeek;

loadWeek = async function () {
  await loadWeekWithShopping();
  renderTasks();
};

loadApp = async function () {
  showPage(currentPage);
  await loadShoppingCategories();
  await loadRecipes();
  await loadWeek();
  await loadWeeklyMenus();
  await loadTasks();
};


// LIVE-SYNCHRONISIERUNG

let realtimeChannel = null;
let refreshTimer = null;
let refreshing = false;
let pendingRefresh = false;

const pendingTables = new Set();

// Änderungen gesammelt aktualisieren

function scheduleRefresh(table = "all") {
  pendingTables.add(table);

  clearTimeout(refreshTimer);

  refreshTimer = setTimeout(
    refreshSharedData,
    350
  );
}

async function refreshSharedData() {
  if (!householdId) return;

  if (refreshing) {
    pendingRefresh = true;
    return;
  }

  refreshing = true;

  const tables = new Set(pendingTables);
  pendingTables.clear();

  const all = tables.has("all");

  try {

    if (
      all ||
      tables.has("recipes") ||
      tables.has("ingredients")
    ) {
      await loadRecipes();
    }

    if (
      all ||
      tables.has("weekly_menus") ||
      tables.has("weekly_menu_items") ||
      tables.has("recipes")
    ) {
      await loadWeeklyMenus();
    }

    if (
      all ||
      tables.has("meal_plan") ||
      tables.has("recipes") ||
      tables.has("ingredients")
    ) {
      await loadWeek();

    } else if (
      tables.has("shopping_items")
    ) {
      await loadShopping();
    }

    if (
      all ||
      tables.has("household_tasks") ||
      tables.has("task_completions")
    ) {
      await loadTasks();
    }

  } catch (error) {
    console.error(
      "Aktualisierung fehlgeschlagen:",
      error
    );
  } finally {
    refreshing = false;

    if (pendingRefresh || pendingTables.size) {
      pendingRefresh = false;

      clearTimeout(refreshTimer);

      refreshTimer = setTimeout(
        refreshSharedData,
        350
      );
    }
  }
}

// Echtzeit-Verbindung herstellen

async function startRealtime() {
  if (realtimeChannel) {
    await db.removeChannel(realtimeChannel);
  }

  realtimeChannel = db.channel(
    "unser-zuhause-" + householdId
  );

  const tables = [
    "recipes",
    "ingredients",
    "weekly_menus",
    "weekly_menu_items",
    "meal_plan",
    "shopping_items",
    "household_tasks",
    "task_completions"
  ];

  tables.forEach(table => {

    realtimeChannel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table,
        filter: "household_id=eq." + householdId
      },
      () => scheduleRefresh(table)
    );

    realtimeChannel.on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table,
        filter: "household_id=eq." + householdId
      },
      () => scheduleRefresh(table)
    );

    realtimeChannel.on(
      "postgres_changes",
      {
        event: "DELETE",
        schema: "public",
        table
      },
      () => scheduleRefresh(table)
    );

  });

  realtimeChannel.subscribe(status => {

    if (status === "SUBSCRIBED") {
      setStatus("Mit unserem Zuhause verbunden");
      scheduleRefresh("all");
    }

    if (
      status === "CHANNEL_ERROR" ||
      status === "TIMED_OUT" ||
      status === "CLOSED"
    ) {
      setStatus("Live-Verbindung unterbrochen");
    }

  });
}

// Beim erneuten Öffnen aktualisieren

document.addEventListener(
  "visibilitychange",
  () => {
    if (
      document.visibilityState === "visible" &&
      householdId
    ) {
      scheduleRefresh("all");
    }
  }
);

// Internetverbindung überwachen

window.addEventListener("online", () => {
  if (householdId) {
    setStatus("Verbindung wird aktualisiert ...");
    startRealtime().catch(console.error);
    scheduleRefresh("all");
  }
});

window.addEventListener("offline", () => {
  setStatus("Keine Internetverbindung");
});

// Rezeptänderungen mit Wochenplan verbinden

const loadRecipesBeforeSync = loadRecipes;

loadRecipes = async function () {
  await loadRecipesBeforeSync();

  if (householdId) {
    scheduleRefresh("meal_plan");
  }
};

// App vollständig starten

loadApp = async function () {
  showPage(currentPage);

  await loadShoppingCategories();
  await loadRecipes();
  await loadWeek();
  await loadWeeklyMenus();
  await loadTasks();

  await startRealtime();
};


// NOTIZENBOARD

let notes = [];

pageTitles.notes = "Unsere Notizen";

// Notizen laden

async function loadNotes() {
  if (!householdId) return;

  const { data, error } = await db
    .from("notes")
    .select("*")
    .eq("household_id", householdId)
    .order("title");

  if (error) throw error;

  notes = data || [];
  renderNotes();
}

// Notizen anzeigen

function renderNotes() {
  $("notes-list").innerHTML = notes.length
    ? notes.map(note => `
      <div class="card">
        <div class="row space-between">
          <h3>${escapeHtml(note.title)}</h3>

          <button class="icon-button"
            onclick="editNote('${note.id}')">
            ⋯
          </button>
        </div>

        <p style="white-space: pre-wrap; overflow-wrap: anywhere;">
          ${escapeHtml(note.description)}
        </p>
      </div>
    `).join("")
    : '<div class="empty-state">Noch keine Notizen vorhanden.</div>';
}

// Notiz erstellen oder bearbeiten

function editNote(id = null) {
  if (!householdId) {
    alert("Bitte zuerst den persönlichen Zugangslink öffnen.");
    return;
  }

  const note = notes.find(n => n.id === id) || {};

  openDialog(`
    <h2>${id ? "Notiz bearbeiten" : "Neue Notiz"}</h2>

    <form id="note-form">

      <label>Titel</label>
      <input id="note-title"
        value="${escapeHtml(note.title)}"
        placeholder="Titel deiner Notiz"
        required>

      <label>Beschreibung</label>
      <textarea id="note-description"
        rows="8"
        placeholder="Deine Gedanken und Ideen ...">${escapeHtml(note.description)}</textarea>

      <button type="submit" class="primary-button">
        Notiz speichern
      </button>

      ${id ? `
        <button type="button" class="danger-button"
          onclick="deleteNote('${id}')">
          Notiz löschen
        </button>
      ` : ""}

      <button type="button" class="secondary-button"
        onclick="closeDialog()">
        Abbrechen
      </button>

    </form>
  `);

  $("note-form").onsubmit = async event => {
    event.preventDefault();

    const button = event.target.querySelector(
      '[type="submit"]'
    );

    button.disabled = true;

    try {
      const title = $("note-title").value.trim();

      if (!title) {
        throw new Error("Bitte einen Titel eingeben.");
      }

      const noteData = {
        title,
        description: $("note-description").value.trim()
      };

      let result;

      if (id) {
        result = await db
          .from("notes")
          .update(noteData)
          .eq("household_id", householdId)
          .eq("id", id);
      } else {
        result = await db
          .from("notes")
          .insert({
            ...noteData,
            household_id: householdId
          });
      }

      if (result.error) throw result.error;

      closeDialog();
      await loadNotes();

    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
}

// Notiz löschen

async function deleteNote(id) {
  if (!confirm("Diese Notiz wirklich löschen?")) return;

  const { error } = await db
    .from("notes")
    .delete()
    .eq("household_id", householdId)
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  closeDialog();
  await loadNotes();
}

// Notizen aktivieren

$("add-note").onclick = () => editNote();

// Beim Öffnen aktualisieren

document.querySelector(
  '[data-page="notes"]'
).addEventListener("click", () => {
  loadNotes().catch(console.error);
});

// Gemeinsame Synchronisierung

let notesChannel = null;

async function startNotesRealtime() {
  if (notesChannel) {
    await db.removeChannel(notesChannel);
  }

  notesChannel = db
    .channel("notes-" + householdId)
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "notes"
    }, () => {
      loadNotes().catch(console.error);
    })
    .subscribe();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && householdId) {
    loadNotes().catch(console.error);
  }
});

// Notizen beim App-Start laden

const loadAppBeforeNotes = loadApp;

loadApp = async function () {
  await loadAppBeforeNotes();
  await startNotesRealtime();
  await loadNotes();
};

connectHousehold();

// SERVICE WORKER AKTIVIEREN

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .then(() => {
        console.log("Service Worker aktiviert");
      })
      .catch(error => {
        console.error("Service Worker:", error);
      });
  });
}






