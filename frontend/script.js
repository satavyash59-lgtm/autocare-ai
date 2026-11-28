// AutoCare AI - Frontend Application
// Vehicle and booking records are stored in AWS DynamoDB via FastAPI.

// Local frontend server (port 5500) connects to backend (port 8000).
// In production, frontend and backend use the same origin.
const API_BASE = location.port === "5500"
  ? "http://localhost:8000"
  : location.origin;

const SERVICE_INTERVAL_KM = 5000;

let vehicles = [];
let bookings = [];

// ---------------- API HELPERS ----------------

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || data.message || `Request failed (${response.status})`);
  }

  return data;
}

async function loadData() {
  try {
    const [vehicleData, bookingData] = await Promise.all([
      apiRequest("/api/vehicles"),
      apiRequest("/api/bookings")
    ]);

    vehicles = vehicleData.vehicles || [];
    bookings = bookingData.bookings || [];

    renderVehicles();
    renderBookings();
    updateDashboard();

    addLog("cloud.sync()", "Vehicle and booking records loaded from DynamoDB");
    addActivity("Cloud data synchronized", "Vehicle and booking records loaded");
  } catch (error) {
    console.error("Data loading failed:", error);
    addLog("cloud.sync()", error.message, "idle");
    alert(`Unable to load cloud data: ${error.message}`);
  }
}

// ---------------- GENERAL HELPERS ----------------

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[c]);
}

function todayLocal() {
  const d = new Date();

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function vehicleStatus(vehicle) {
  const distance = Math.max(
    0,
    Number(vehicle.currentKm) - Number(vehicle.lastServiceKm)
  );

  const remaining = SERVICE_INTERVAL_KM - distance;

  const status = remaining <= 0
    ? "Service Due"
    : remaining <= 500
      ? "Approaching"
      : "On Track";

  const score = Math.max(
    0,
    Math.min(100, Math.round((remaining / SERVICE_INTERVAL_KM) * 100))
  );

  return { distance, remaining, status, score };
}

// ---------------- NAVIGATION ----------------

const sidebar = document.getElementById("sidebar");
const navLinks = [...document.querySelectorAll(".nav-link")];
const sections = [...document.querySelectorAll(".page-section")];

function showSection(id) {
  if (!sections.some(section => section.id === id)) {
    id = "dashboard";
  }

  sections.forEach(section =>
    section.classList.toggle("active", section.id === id)
  );

  navLinks.forEach(link =>
    link.classList.toggle("active", link.dataset.section === id)
  );

  sidebar.classList.remove("open");

  document.getElementById("workspaceScroll").scrollTop = 0;

  if (location.hash !== `#${id}`) {
    history.replaceState(null, "", `#${id}`);
  }
}

navLinks.forEach(link => {
  link.addEventListener("click", e => {
    e.preventDefault();
    showSection(link.dataset.section);
  });
});

document.addEventListener("click", e => {
  const target = e.target.closest("[data-target]");

  if (target) {
    showSection(target.dataset.target);
  }
});

document.getElementById("menuButton").addEventListener("click", () => {
  sidebar.classList.toggle("open");
});

document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    document.getElementById("globalSearch").focus();
  }

  if (e.key === "Escape") {
    sidebar.classList.remove("open");
    document.getElementById("searchResults").hidden = true;
  }
});

// ---------------- ACTIVITY AND LOGS ----------------

function addActivity(title, detail, tag = "NOW") {
  const panel = document.getElementById("activityPanel");
  const row = document.createElement("div");

  row.className = "activity-row";

  row.innerHTML = `
    <span class="activity-marker"></span>
    <div class="activity-content">
      <strong>${escapeHTML(title)}</strong>
      <span>${escapeHTML(detail)}</span>
    </div>
    <time>${escapeHTML(tag)}</time>
  `;

  panel.prepend(row);

  while (panel.children.length > 5) {
    panel.lastElementChild.remove();
  }
}

function addLog(name, detail, state = "success") {
  const log = document.getElementById("executionLog");
  const row = document.createElement("div");

  row.className = "log-entry";

  const time = new Date().toLocaleTimeString("en-IN", {
    hour12: false
  });

  row.innerHTML = `
    <time>${time}</time>
    <i class="log-dot ${state}"></i>
    <div>
      <strong>${escapeHTML(name)}</strong>
      <p>${escapeHTML(detail)}</p>
    </div>
  `;

  log.prepend(row);

  while (log.children.length > 8) {
    log.lastElementChild.remove();
  }
}

// ---------------- VEHICLES ----------------

function renderVehicles() {
  const list = document.getElementById("vehicleList");
  const table = document.getElementById("vehicleTableBody");

  document.getElementById("garageCount").textContent =
    `${String(vehicles.length).padStart(2, "0")} RECORDS`;

  if (!vehicles.length) {
    list.innerHTML = `
      <div class="empty-inline">
        No vehicles registered yet. Add a vehicle to start tracking maintenance.
      </div>
    `;

    table.innerHTML = `
      <tr>
        <td colspan="4" class="table-empty">
          <div class="empty-wireframe">
            <svg class="vehicle-empty-icon" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <path d="m10 38 5-13c1-3 3-5 7-5h20c4 0 6 2 7 5l5 13"
                stroke="currentColor" stroke-width="1.6"/>
              <path d="M7 38h50v10H7z"
                stroke="currentColor" stroke-width="1.6"/>
              <path d="m17 38 4-11h22l4 11"
                stroke="currentColor" stroke-width="1.6"/>
              <circle cx="18" cy="48" r="4"
                stroke="currentColor" stroke-width="1.6"/>
              <circle cx="46" cy="48" r="4"
                stroke="currentColor" stroke-width="1.6"/>
            </svg>
            <strong>No vehicles connected</strong>
            <span>Add your vehicle to unlock predictive maintenance and OBD-II diagnostics.</span>
            <button class="primary-button" data-target="vehicles">+ Add Vehicle</button>
          </div>
        </td>
      </tr>
    `;

    return;
  }

  list.innerHTML = "";
  table.innerHTML = "";

  vehicles.forEach(vehicle => {
    const s = vehicleStatus(vehicle);

    const card = document.createElement("article");
    card.className = "record-card";

    card.innerHTML = `
      <h3>
        ${escapeHTML(vehicle.name)}
        <span class="record-meta">· ${escapeHTML(vehicle.number)}</span>
      </h3>

      <p>
        ${escapeHTML(vehicle.model)} ·
        <span class="mono">${Number(vehicle.currentKm).toLocaleString("en-IN")} km</span>
      </p>

      <p>
        Last service:
        <span class="mono">${Number(vehicle.lastServiceKm).toLocaleString("en-IN")} km</span>
      </p>

      <p>
        Estimated status:
        <strong class="status-text ${s.remaining <= 0 ? "due" : s.remaining <= 500 ? "warning" : ""}">
          ${s.status}
        </strong>
      </p>

      <div class="record-actions">
        <button class="secondary-button" data-remove-vehicle="${vehicle.id}">
          Remove vehicle
        </button>
      </div>
    `;

    list.appendChild(card);

    const tr = document.createElement("tr");

    const statusClass = s.remaining <= 0
      ? "due"
      : s.remaining <= 500
        ? "warning"
        : "";

    const interval = s.remaining <= 0
      ? "DUE"
      : `${s.remaining.toLocaleString("en-IN")} km`;

    tr.innerHTML = `
      <td>
        <strong>${escapeHTML(vehicle.name)}</strong><br>
        <span class="record-meta">
          ${escapeHTML(vehicle.model)} · ${escapeHTML(vehicle.number)}
        </span>
      </td>

      <td class="mono">
        ${Number(vehicle.currentKm).toLocaleString("en-IN")} km
      </td>

      <td>
        <span class="health-track">
          <span class="health-fill" style="width:${s.score}%"></span>
        </span>
        <span class="status-text ${statusClass}">${s.status}</span>
      </td>

      <td class="mono">${interval}</td>
    `;

    table.appendChild(tr);
  });
}

async function registerVehicle(vehicle) {
  const data = await apiRequest("/api/vehicles", {
    method: "POST",
    body: JSON.stringify(vehicle)
  });

  await loadData();

  addActivity(
    "Vehicle registered",
    `${data.vehicle.name} · ${data.vehicle.number}`
  );

  alert("Vehicle registered successfully.");
}

document.getElementById("vehicleForm").addEventListener("submit", async e => {
  e.preventDefault();

  const vehicle = {
    name: document.getElementById("vehicleName").value.trim(),
    number: document.getElementById("vehicleNumber").value.trim().toUpperCase(),
    model: document.getElementById("vehicleModel").value.trim(),
    currentKm: Number(document.getElementById("currentKm").value),
    lastServiceKm: Number(document.getElementById("lastServiceKm").value)
  };

  if (
    !Number.isFinite(vehicle.currentKm) ||
    !Number.isFinite(vehicle.lastServiceKm) ||
    vehicle.currentKm < 0 ||
    vehicle.lastServiceKm < 0
  ) {
    alert("Enter valid non-negative odometer readings.");
    return;
  }

  if (vehicle.lastServiceKm > vehicle.currentKm) {
    alert("Last service reading cannot exceed current odometer reading.");
    return;
  }

  if (vehicles.some(v => v.number === vehicle.number)) {
    alert("This registration number is already registered.");
    return;
  }

  const button = e.target.querySelector('button[type="submit"]');

  if (button) button.disabled = true;

  try {
    await registerVehicle(vehicle);
    e.target.reset();
  } catch (error) {
    alert(`Unable to register vehicle: ${error.message}`);
  } finally {
    if (button) button.disabled = false;
  }
});

document.getElementById("vehicleList").addEventListener("click", async e => {
  const button = e.target.closest("[data-remove-vehicle]");

  if (!button) return;

  const id = button.dataset.removeVehicle;

  if (!confirm("Remove this vehicle from your garage?")) return;

  button.disabled = true;

  try {
    await apiRequest(`/api/vehicles/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });

    await loadData();

    addActivity("Vehicle removed", "A vehicle record was removed");
    alert("Vehicle removed successfully.");
  } catch (error) {
    button.disabled = false;
    alert(`Unable to remove vehicle: ${error.message}`);
  }
});

// ---------------- SERVICE REMINDERS ----------------

function renderReminders() {
  const target = document.getElementById("reminderList");

  if (!vehicles.length) {
    target.innerHTML = `
      <div class="empty-inline">
        Register a vehicle to calculate its estimated service interval.
      </div>
    `;

    return;
  }

  target.innerHTML = "";

  vehicles.forEach(vehicle => {
    const s = vehicleStatus(vehicle);

    const card = document.createElement("article");
    card.className = "record-card";

    card.innerHTML = `
      <h4>
        ${escapeHTML(vehicle.name)}
        <span class="record-meta">· ${escapeHTML(vehicle.number)}</span>
      </h4>

      <p>${escapeHTML(vehicle.model)}</p>

      <p>
        Distance since last service:
        <span class="mono">${s.distance.toLocaleString("en-IN")} km</span>
      </p>

      <p>
        Estimated remaining interval:
        <span class="mono">
          ${s.remaining <= 0 ? "0 km — service due" : s.remaining.toLocaleString("en-IN") + " km"}
        </span>
      </p>

      <p>
        <strong class="status-text ${s.remaining <= 0 ? "due" : s.remaining <= 500 ? "warning" : ""}">
          ${s.status}
        </strong>
      </p>
    `;

    target.appendChild(card);
  });
}

// ---------------- BOOKINGS ----------------

function renderBookings() {
  const list = document.getElementById("bookingList");

  document.getElementById("bookingListCount").textContent =
    `${String(bookings.length).padStart(2, "0")} REQUESTS`;

  if (!bookings.length) {
    list.innerHTML = `
      <div class="empty-inline">No service requests yet.</div>
    `;

    return;
  }

  list.innerHTML = "";

  bookings.forEach(booking => {
    const card = document.createElement("article");
    card.className = "record-card";

    card.innerHTML = `
      <h4>${escapeHTML(booking.service)}</h4>

      <p>
        Vehicle:
        <span class="mono">${escapeHTML(booking.vehicle)}</span>
      </p>

      <p>
        Preferred date:
        <span class="mono">${escapeHTML(booking.date)}</span>
      </p>

      <p>${escapeHTML(booking.notes || "No additional notes")}</p>

      <p><strong class="status-text">Request created</strong></p>

      <div class="record-actions">
        <button class="secondary-button" data-remove-booking="${booking.id}">
          Delete request
        </button>
      </div>
    `;

    list.appendChild(card);
  });
}

document.getElementById("bookingDate").min = todayLocal();

document.getElementById("bookingForm").addEventListener("submit", async e => {
  e.preventDefault();

  const booking = {
    vehicle: document.getElementById("bookingVehicle").value.trim().toUpperCase(),
    service: document.getElementById("serviceType").value,
    date: document.getElementById("bookingDate").value,
    notes: document.getElementById("bookingNotes").value.trim()
  };

  if (!booking.date || booking.date < todayLocal()) {
    alert("Select today or a future date.");
    return;
  }

  const button = e.target.querySelector('button[type="submit"]');

  if (button) button.disabled = true;

  try {
    const data = await apiRequest("/api/bookings", {
      method: "POST",
      body: JSON.stringify(booking)
    });

    await loadData();

    e.target.reset();

    document.getElementById("bookingDate").min = todayLocal();

    addActivity(
      "Service request created",
      `${data.booking.service} · ${data.booking.vehicle}`
    );

    alert("Service request created successfully.");
  } catch (error) {
    alert(`Unable to create booking: ${error.message}`);
  } finally {
    if (button) button.disabled = false;
  }
});

document.getElementById("bookingList").addEventListener("click", async e => {
  const button = e.target.closest("[data-remove-booking]");

  if (!button) return;

  const id = button.dataset.removeBooking;

  if (!confirm("Delete this service request?")) return;

  button.disabled = true;

  try {
    await apiRequest(`/api/bookings/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });

    await loadData();

    addActivity("Booking deleted", "A service request was removed");
    alert("Booking deleted successfully.");
  } catch (error) {
    button.disabled = false;
    alert(`Unable to delete booking: ${error.message}`);
  }
});

// ---------------- DASHBOARD ----------------

function updateDashboard() {
  document.getElementById("vehicleCount").textContent =
    String(vehicles.length).padStart(2, "0");

  const due = vehicles.filter(
    v => vehicleStatus(v).remaining <= 500
  ).length;

  document.getElementById("reminderCount").textContent =
    String(due).padStart(2, "0");

  document.getElementById("bookingCount").textContent =
    String(bookings.length).padStart(2, "0");

  document.getElementById("navReminderCount").textContent = due;

  renderReminders();
}

// ---------------- AI AGENT ----------------

function appendMessage(container, message, role) {
  const node = document.createElement("div");

  node.className = `message ${role}-message`;

  if (role === "assistant") {
    const label = document.createElement("div");
    label.className = "message-label";
    label.textContent = "AUTOCARE AGENT";

    const p = document.createElement("p");
    p.textContent = message;

    node.append(label, p);
  } else {
    node.textContent = message;
  }

  container.appendChild(node);
  container.scrollTop = container.scrollHeight;

  return node;
}

async function sendToAgent(message, container) {
  if (!message.trim()) return;

  appendMessage(container, message, "user");

  const pending = appendMessage(
    container,
    "Analyzing your request...",
    "assistant"
  );

  addLog("agent.process_request()", "User request received");

  const buttons = [...document.querySelectorAll(".send-button")];

  buttons.forEach(b => b.disabled = true);

  try {
    addLog("agent.invoke()", "Sending request to Google ADK");

    const data = await apiRequest("/api/chat", {
      method: "POST",
      body: JSON.stringify({ message })
    });

    const answer =
      data.response ||
      data.message ||
      "The agent returned an empty response.";

    pending.querySelector("p").textContent = answer;

    addLog("agent.response()", "Response received successfully");

    addActivity(
      "Agent completed a request",
      message.length > 55 ? message.slice(0, 52) + "..." : message
    );

  } catch (error) {
    pending.querySelector("p").textContent =
      `Unable to reach the AutoCare agent: ${error.message}. Check that the backend server is running.`;

    addLog("agent.error()", error.message, "idle");

  } finally {
    buttons.forEach(b => b.disabled = false);
    container.scrollTop = container.scrollHeight;
  }
}

document.getElementById("chatForm").addEventListener("submit", e => {
  e.preventDefault();

  const input = document.getElementById("chatInput");
  const message = input.value.trim();

  if (!message) return;

  input.value = "";

  sendToAgent(
    message,
    document.getElementById("chatMessages")
  );
});

document.getElementById("diagnosticsForm").addEventListener("submit", e => {
  e.preventDefault();

  const input = document.getElementById("diagnosticsInput");
  const message = input.value.trim();

  if (!message) return;

  input.value = "";

  sendToAgent(
    message,
    document.getElementById("diagnosticsMessages")
  );
});

document.querySelectorAll(".quick-chip").forEach(button => {
  button.addEventListener("click", () => {
    showSection("dashboard");

    sendToAgent(
      button.dataset.prompt,
      document.getElementById("chatMessages")
    );

    document.getElementById("chatInput").focus();
  });
});

// ---------------- GLOBAL SEARCH ----------------

const globalSearch = document.querySelector(".command-box input");
const searchResults = document.getElementById("searchResults");

const searchablePages = [
  {
    label: "Overview",
    section: "dashboard",
    keywords: "dashboard home overview"
  },
  {
    label: "Garage",
    section: "vehicles",
    keywords: "vehicle garage register car"
  },
  {
    label: "Diagnostics & Agent",
    section: "assistant",
    keywords: "diagnostic agent obd warning code"
  },
  {
    label: "Service Schedule",
    section: "reminders",
    keywords: "service reminder maintenance interval"
  },
  {
    label: "Bookings",
    section: "booking",
    keywords: "booking appointment service request"
  }
];

function showSearchResults(query) {
  const q = query.trim().toLowerCase();

  if (!q) {
    searchResults.hidden = true;
    return;
  }

  const pages = searchablePages.filter(p =>
    `${p.label} ${p.keywords}`.toLowerCase().includes(q)
  );

  const foundVehicles = vehicles.filter(v =>
    `${v.name} ${v.number} ${v.model}`.toLowerCase().includes(q)
  );

  const items = [
    ...pages.map(p => ({
      label: p.label,
      meta: "GO TO PAGE",
      action: () => {
        showSection(p.section);
        globalSearch.value = "";
      }
    })),

    ...foundVehicles.map(v => ({
      label: `${v.name} · ${v.number}`,
      meta: "VEHICLE RECORD",
      action: () => {
        showSection("vehicles");
        globalSearch.value = "";
      }
    }))
  ];

  if (!items.length) {
    items.push({
      label: `Ask AutoCare Agent about "${query.trim()}"`,
      meta: "ASK AGENT",
      action: () => {
        showSection("dashboard");
        globalSearch.value = "";

        sendToAgent(
          query.trim(),
          document.getElementById("chatMessages")
        );
      }
    });
  }

  searchResults.innerHTML = "";

  items.slice(0, 6).forEach(item => {
    const button = document.createElement("button");

    button.className = "search-result";

    button.innerHTML = `
      <span>${escapeHTML(item.label)}</span>
      <small>${escapeHTML(item.meta)}</small>
    `;

    button.addEventListener("click", () => {
      searchResults.hidden = true;
      item.action();
    });

    searchResults.appendChild(button);
  });

  searchResults.hidden = false;
}

globalSearch.addEventListener("input", () => {
  showSearchResults(globalSearch.value);
});

globalSearch.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    const first = searchResults.querySelector(".search-result");

    if (first && !searchResults.hidden) {
      first.click();
    } else if (globalSearch.value.trim()) {
      const query = globalSearch.value.trim();

      searchResults.hidden = true;
      globalSearch.value = "";

      showSection("dashboard");

      sendToAgent(
        query,
        document.getElementById("chatMessages")
      );
    }
  }
});

document.addEventListener("click", e => {
  if (!e.target.closest(".command-section")) {
    searchResults.hidden = true;
  }
});

// ---------------- INITIALIZATION ----------------

document.getElementById("currentDate").textContent =
  new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).toUpperCase();

const initial = location.hash.replace("#", "");

showSection(
  ["dashboard", "vehicles", "assistant", "reminders", "booking"].includes(initial)
    ? initial
    : "dashboard"
);

// Load real data from AWS DynamoDB through FastAPI.
loadData();
