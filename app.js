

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

connectHousehold();
