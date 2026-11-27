const API_BASE = "http://localhost:8000";

let vehicles = JSON.parse(localStorage.getItem("autocare_vehicles") || "[]");
let bookings = JSON.parse(localStorage.getItem("autocare_bookings") || "[]");

const sections = document.querySelectorAll(".page-section");
const navLinks = document.querySelectorAll(".nav-link");
const sidebar = document.getElementById("sidebar");


// NAVIGATION

function showSection(sectionId) {
    sections.forEach(section => {
        section.classList.toggle("active", section.id === sectionId);
    });

    navLinks.forEach(link => {
        link.classList.toggle(
            "active",
            link.getAttribute("href") === `#${sectionId}`
        );
    });

    sidebar.classList.remove("open");

    const title = {
        dashboard: "OVERVIEW",
        vehicles: "GARAGE",
        assistant: "DIAGNOSTICS & AGENT",
        reminders: "SERVICE SCHEDULE",
        booking: "BOOKINGS"
    };

    const breadcrumb = document.querySelector(".breadcrumb");

    if (breadcrumb) {
        breadcrumb.innerHTML = `WORKSPACE <span>/</span> ${title[sectionId]}`;
    }

    history.replaceState(null, "", `#${sectionId}`);
}

navLinks.forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();
        showSection(link.getAttribute("href").substring(1));
    });
});

document.querySelectorAll("[data-target]").forEach(button => {
    button.addEventListener("click", () => {
        showSection(button.dataset.target);
    });
});

document.getElementById("menuButton").addEventListener("click", () => {
    sidebar.classList.toggle("open");
});


// HTML ESCAPING

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}


// VEHICLE MANAGEMENT

const vehicleForm = document.getElementById("vehicleForm");

vehicleForm.addEventListener("submit", event => {
    event.preventDefault();

    const vehicle = {
        id: Date.now(),
        name: document.getElementById("vehicleName").value.trim(),
        number: document.getElementById("vehicleNumber").value.trim().toUpperCase(),
        model: document.getElementById("vehicleModel").value.trim(),
        currentKm: Number(document.getElementById("currentKm").value),
        lastServiceKm: Number(document.getElementById("lastServiceKm").value)
    };

    if (vehicle.lastServiceKm > vehicle.currentKm) {
        alert("Last service reading cannot exceed current odometer reading.");
        return;
    }

    if (vehicles.some(item => item.number === vehicle.number)) {
        alert("This registration number is already registered.");
        return;
    }

    vehicles.push(vehicle);

    saveVehicles();
    vehicleForm.reset();

    alert("Vehicle registered successfully.");
});

function saveVehicles() {
    localStorage.setItem("autocare_vehicles", JSON.stringify(vehicles));

    renderVehicles();
    renderVehicleTable();
    updateDashboard();
}

function calculateVehicleStatus(vehicle) {
    const distance = vehicle.currentKm - vehicle.lastServiceKm;
    const remaining = 5000 - distance;

    let status;

    if (remaining <= 0) {
        status = "Service Due";
    } else if (remaining <= 500) {
        status = "Service Approaching";
    } else {
        status = "Healthy";
    }

    const health = Math.max(0, Math.min(100, Math.round((remaining / 5000) * 100)));

    return { distance, remaining, status, health };
}

function renderVehicles() {
    const vehicleList = document.getElementById("vehicleList");

    vehicleList.innerHTML = "";

    if (vehicles.length === 0) {
        vehicleList.innerHTML = `
            <div class="empty-wireframe">
                No registered vehicles.
                <span>Add your first vehicle to begin monitoring.</span>
            </div>
        `;
        return;
    }

    vehicles.forEach(vehicle => {
        const card = document.createElement("article");
        card.className = "vehicle-card";

        const status = calculateVehicleStatus(vehicle);

        card.innerHTML = `
            <h3>${escapeHTML(vehicle.name)}</h3>
            <p>Registration: <span class="mono">${escapeHTML(vehicle.number)}</span></p>
            <p>Model: ${escapeHTML(vehicle.model)}</p>
            <p>Odometer: <span class="mono">${vehicle.currentKm.toLocaleString("en-IN")} km</span></p>
            <p>Last service: <span class="mono">${vehicle.lastServiceKm.toLocaleString("en-IN")} km</span></p>
            <p>Status: ${escapeHTML(status.status)}</p>
            <button class="secondary-button" data-delete="${vehicle.id}">Remove Vehicle</button>
        `;

        vehicleList.appendChild(card);
    });

    vehicleList.querySelectorAll("[data-delete]").forEach(button => {
        button.addEventListener("click", () => {
            if (!confirm("Remove this vehicle from your garage?")) return;

            vehicles = vehicles.filter(
                vehicle => vehicle.id !== Number(button.dataset.delete)
            );

            saveVehicles();
        });
    });
}


// VEHICLE TELEMETRY TABLE

function renderVehicleTable() {
    const tableBody = document.getElementById("vehicleTableBody");

    if (vehicles.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4" class="table-empty">
                    <div class="empty-wireframe">
                        <div class="empty-symbol">+</div>
                        <div>No vehicle telemetry available</div>
                        <span>Register a vehicle to initialize your garage.</span>
                        <button class="text-action" data-target="vehicles">+ Register Vehicle</button>
                    </div>
                </td>
            </tr>
        `;

        tableBody.querySelector("[data-target]").addEventListener("click", () => {
            showSection("vehicles");
        });

        return;
    }

    tableBody.innerHTML = "";

    vehicles.forEach(vehicle => {
        const status = calculateVehicleStatus(vehicle);

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <strong>${escapeHTML(vehicle.name)}</strong><br>
                <span class="mono" style="color:#8B949E;font-size:9px">
                    ${escapeHTML(vehicle.number)}
                </span>
            </td>

            <td class="mono">
                ${vehicle.currentKm.toLocaleString("en-IN")} km
            </td>

            <td>
                <span class="health-bar">
                    <span class="health-fill" style="width:${status.health}%"></span>
                </span>
                <span class="health-number">${status.health}%</span>
            </td>

            <td class="mono">
                ${status.remaining <= 0
                    ? "DUE"
                    : status.remaining.toLocaleString("en-IN") + " km"}
            </td>
        `;

        tableBody.appendChild(row);
    });
}


// DASHBOARD METRICS

function updateDashboard() {
    document.getElementById("vehicleCount").textContent = vehicles.length;

    document.getElementById("bookingCount").textContent = bookings.length;

    const dueCount = vehicles.filter(vehicle => {
        return calculateVehicleStatus(vehicle).remaining <= 500;
    }).length;

    document.getElementById("reminderCount").textContent = dueCount;

    renderReminders();
}


// SERVICE REMINDERS

function renderReminders() {
    const reminderList = document.getElementById("reminderList");

    if (vehicles.length === 0) {
        reminderList.innerHTML = `
            <div class="empty-wireframe">
                No service data available.
                <span>Register a vehicle to calculate its service interval.</span>
            </div>
        `;
        return;
    }

    reminderList.innerHTML = "";

    vehicles.forEach(vehicle => {
        const status = calculateVehicleStatus(vehicle);

        const record = document.createElement("div");
        record.className = "record-card";

        record.innerHTML = `
            <h4>${escapeHTML(vehicle.name)} — ${escapeHTML(vehicle.number)}</h4>
            <p>Distance since service: <span class="mono">${status.distance.toLocaleString("en-IN")} km</span></p>
            <p>Remaining interval: <span class="mono">${Math.max(0, status.remaining).toLocaleString("en-IN")} km</span></p>
            <p class="status">Status: ${escapeHTML(status.status)}</p>
        `;

        reminderList.appendChild(record);
    });
}


// SERVICE BOOKINGS

document.getElementById("bookingForm").addEventListener("submit", event => {
    event.preventDefault();

    const booking = {
        id: Date.now(),
        vehicle: document.getElementById("bookingVehicle").value.trim().toUpperCase(),
        service: document.getElementById("serviceType").value,
        date: document.getElementById("bookingDate").value,
        notes: document.getElementById("bookingNotes").value.trim()
    };

    if (booking.date < new Date().toISOString().split("T")[0]) {
        alert("Select today or a future date.");
        return;
    }

    bookings.push(booking);

    localStorage.setItem("autocare_bookings", JSON.stringify(bookings));

    event.target.reset();

    renderBookings();
    updateDashboard();

    alert("Service request created successfully.");
});

function renderBookings() {
    const bookingList = document.getElementById("bookingList");

    if (bookings.length === 0) {
        bookingList.innerHTML = `
            <div class="empty-wireframe">
                No service requests found.
                <span>Your submitted bookings will appear here.</span>
            </div>
        `;
        return;
    }

    bookingList.innerHTML = "";

    bookings.forEach(booking => {
        const record = document.createElement("div");
        record.className = "record-card";

        record.innerHTML = `
            <h4>${escapeHTML(booking.service)}</h4>
            <p>Vehicle: <span class="mono">${escapeHTML(booking.vehicle)}</span></p>
            <p>Date: <span class="mono">${escapeHTML(booking.date)}</span></p>
            <p>Details: ${escapeHTML(booking.notes || "No additional details")}</p>
            <p class="status">Status: Request Created</p>
        `;

        bookingList.appendChild(record);
    });
}


// AGENT EXECUTION LOG

function addExecutionLog(functionName, description) {
    const log = document.getElementById("executionLog");

    const entry = document.createElement("div");
    entry.className = "log-entry";

    const time = new Date().toLocaleTimeString("en-IN", {
        hour12: false
    });

    entry.innerHTML = `
        <span class="log-time">${time}</span>
        <span class="log-dot success"></span>
        <div>
            <strong>${escapeHTML(functionName)}</strong>
            <p>${escapeHTML(description)}</p>
        </div>
    `;

    log.prepend(entry);

    while (log.children.length > 8) {
        log.lastElementChild.remove();
    }
}


// AI CHAT

function addMessage(container, message, sender) {
    const messageElement = document.createElement("div");
    messageElement.className = `message ${sender}-message`;

    if (sender === "assistant") {
        const label = document.createElement("div");
        label.className = "message-label";
        label.textContent = "AUTOCARE AGENT";

        const paragraph = document.createElement("p");
        paragraph.textContent = message;

        messageElement.append(label, paragraph);
    } else {
        messageElement.textContent = message;
    }

    container.appendChild(messageElement);
    container.scrollTop = container.scrollHeight;

    return messageElement;
}

async function sendToAgent(message, container) {
    addMessage(container, message, "user");

    const loading = addMessage(
        container,
        "Processing request...",
        "assistant"
    );

    addExecutionLog("agent.process_request()", "User request received");

    try {
        addExecutionLog("agent.invoke()", "Sending request to Google ADK");

        const response = await fetch(`${API_BASE}/api/chat`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ message })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Agent request failed");
        }

        loading.querySelector("p").textContent =
            data.response || "No response generated.";

        addExecutionLog("agent.response()", "Response received successfully");

    } catch (error) {
        loading.querySelector("p").textContent =
            `Connection error: ${error.message}`;

        addExecutionLog("agent.error()", error.message);

    }

    container.scrollTop = container.scrollHeight;
}


// MAIN AGENT CHAT

const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const chatMessages = document.getElementById("chatMessages");

chatForm.addEventListener("submit", async event => {
    event.preventDefault();

    const message = chatInput.value.trim();

    if (!message) return;

    chatInput.value = "";

    const button = chatForm.querySelector("button");
    button.disabled = true;

    try {
        await sendToAgent(message, chatMessages);
    } finally {
        button.disabled = false;
        chatInput.focus();
    }
});


// DIAGNOSTICS CHAT

const diagnosticsForm = document.getElementById("diagnosticsForm");
const diagnosticsInput = document.getElementById("diagnosticsInput");
const diagnosticsMessages = document.getElementById("diagnosticsMessages");

diagnosticsForm.addEventListener("submit", async event => {
    event.preventDefault();

    const message = diagnosticsInput.value.trim();

    if (!message) return;

    diagnosticsInput.value = "";

    const button = diagnosticsForm.querySelector("button");
    button.disabled = true;

    try {
        await sendToAgent(message, diagnosticsMessages);
    } finally {
        button.disabled = false;
        diagnosticsInput.focus();
    }
});


// COMMAND BAR

const agentCommand = document.getElementById("agentCommand");

agentCommand.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        const message = agentCommand.value.trim();

        if (!message) return;

        agentCommand.value = "";

        showSection("assistant");

        sendToAgent(message, diagnosticsMessages);
    }
});

document.querySelectorAll(".quick-chip").forEach(button => {
    button.addEventListener("click", () => {
        const message = button.dataset.prompt;

        showSection("assistant");

        sendToAgent(message, diagnosticsMessages);
    });
});


// KEYBOARD SHORTCUT

document.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        agentCommand.focus();
    }

    if (event.key === "Escape") {
        sidebar.classList.remove("open");
    }
});


// INITIALIZATION

const validSections = [
    "dashboard",
    "vehicles",
    "assistant",
    "reminders",
    "booking"
];

const initialSection = window.location.hash.substring(1);

showSection(
    validSections.includes(initialSection)
        ? initialSection
        : "dashboard"
);

renderVehicles();
renderVehicleTable();
renderBookings();
updateDashboard();
