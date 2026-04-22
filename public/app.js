const state = {
  users: [],
  suppliers: [],
  stats: null,
  activeSupplierId: null,
  filters: {
    search: "",
    status: "all",
  },
};

const elements = {
  actorSelect: document.getElementById("actorSelect"),
  createdBy: document.getElementById("createdBy"),
  updatedBy: document.getElementById("updatedBy"),
  supplierTableBody: document.getElementById("supplierTableBody"),
  statsGrid: document.getElementById("statsGrid"),
  recentUpdates: document.getElementById("recentUpdates"),
  topCities: document.getElementById("topCities"),
  formTitle: document.getElementById("formTitle"),
  supplierForm: document.getElementById("supplierForm"),
  supplierId: document.getElementById("supplierId"),
  supplierCode: document.getElementById("supplierCode"),
  name: document.getElementById("name"),
  contactPerson: document.getElementById("contactPerson"),
  phone: document.getElementById("phone"),
  email: document.getElementById("email"),
  street: document.getElementById("street"),
  district: document.getElementById("district"),
  city: document.getElementById("city"),
  taxCode: document.getElementById("taxCode"),
  supplierStatus: document.getElementById("supplierStatus"),
  logo: document.getElementById("logo"),
  notes: document.getElementById("notes"),
  searchInput: document.getElementById("searchInput"),
  statusSelect: document.getElementById("statusSelect"),
  deleteSupplierBtn: document.getElementById("deleteSupplierBtn"),
  resetFormBtn: document.getElementById("resetFormBtn"),
  refreshStatsBtn: document.getElementById("refreshStatsBtn"),
  reloadDataBtn: document.getElementById("reloadDataBtn"),
  importFileInput: document.getElementById("importFileInput"),
  exportExcelBtn: document.getElementById("exportExcelBtn"),
  downloadTemplateBtn: document.getElementById("downloadTemplateBtn"),
  toast: document.getElementById("toast"),
};

async function apiFetch(endpoint, options = {}) {
  const response = await fetch(endpoint, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.blob();

  if (!response.ok) {
    throw new Error(data.message || "Yeu cau that bai");
  }

  return data;
}

function showToast(message, type = "info") {
  elements.toast.textContent = message;
  elements.toast.classList.remove("hidden");
  elements.toast.style.background =
    type === "error" ? "#7c2b23" : type === "success" ? "#0b7a5a" : "#102c25";
  clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => {
    elements.toast.classList.add("hidden");
  }, 3000);
}

function getSelectedActor() {
  return elements.actorSelect.value;
}

function formatDate(value) {
  if (!value) {
    return "--";
  }
  return new Date(value).toLocaleString("vi-VN");
}

function buildStatusBadge(supplier) {
  if (supplier.status === "inactive") {
    return '<span class="status-badge status-inactive">Ngung hoat dong</span>';
  }
  return '<span class="status-badge status-active">Dang hoat dong</span>';
}

function renderUsers() {
  const options = state.users
    .map(
      (user) =>
        `<option value="${user._id}">${user.displayName} - ${user.role === "admin" ? "Admin" : "Staff"}</option>`
    )
    .join("");

  [elements.actorSelect, elements.createdBy, elements.updatedBy].forEach((select) => {
    select.innerHTML = options;
  });
}

function renderStats() {
  const stats = state.stats;
  if (!stats) {
    return;
  }

  elements.statsGrid.innerHTML = `
    <article>
      <p class="eyebrow">Tong ho so</p>
      <strong>${stats.total}</strong>
      <span class="meta-line">Tong so nha cung cap hien co trong he thong</span>
    </article>
    <article>
      <p class="eyebrow">Dang hoat dong</p>
      <strong>${stats.active}</strong>
      <span class="meta-line">San sang giao dich</span>
    </article>
    <article>
      <p class="eyebrow">Tam dung</p>
      <strong>${stats.inactive}</strong>
      <span class="meta-line">Can kiem tra lai quan he hop tac</span>
    </article>
  `;

  elements.recentUpdates.innerHTML = stats.recentUpdates.length
    ? stats.recentUpdates
        .map(
          (item) => `
            <div class="activity-item">
              <strong>${item.name}</strong>
              <div class="meta-line">${item.status === "active" ? "Dang hoat dong" : "Ngung hoat dong"}</div>
              <div class="meta-line">${formatDate(item.updatedAt)}</div>
            </div>
          `
        )
        .join("")
    : '<div class="activity-item">Chua co du lieu cap nhat.</div>';

  elements.topCities.innerHTML = stats.topCities.length
    ? stats.topCities
        .map(
          (item) => `
            <div class="city-item">
              <strong>${item.city}</strong>
              <div class="meta-line">${item.count} nha cung cap</div>
            </div>
          `
        )
        .join("")
    : '<div class="city-item">Chua co du lieu thanh pho.</div>';
}

function renderSuppliers() {
  if (!state.suppliers.length) {
    elements.supplierTableBody.innerHTML = `
      <tr>
        <td colspan="7">Khong tim thay nha cung cap phu hop.</td>
      </tr>
    `;
    return;
  }

  elements.supplierTableBody.innerHTML = state.suppliers
    .map(
      (supplier) => `
        <tr>
          <td><strong>${supplier.supplierCode}</strong></td>
          <td>
            <strong>${supplier.name}</strong>
            <div class="meta-line">${supplier.taxCode}</div>
          </td>
          <td>
            <strong>${supplier.contactPerson}</strong>
            <div class="meta-line">${supplier.phone}</div>
            <div class="meta-line">${supplier.email}</div>
          </td>
          <td>
            <strong>${supplier.address.city}</strong>
            <div class="meta-line">${supplier.address.district}</div>
            <div class="meta-line">${supplier.address.street}</div>
          </td>
          <td>${buildStatusBadge(supplier)}</td>
          <td>
            <div class="meta-line">${supplier.updatedByName || "--"}</div>
            <div class="meta-line">${formatDate(supplier.updatedAt)}</div>
          </td>
          <td>
            <div class="table-actions">
              <button data-action="edit" data-id="${supplier._id}" class="ghost-btn">Sua</button>
              <button data-action="delete" data-id="${supplier._id}" class="danger-btn">Xoa</button>
            </div>
          </td>
        </tr>
      `
    )
    .join("");
}

function resetForm() {
  state.activeSupplierId = null;
  elements.formTitle.textContent = "Tạo nhà cung cấp mới";
  elements.supplierForm.reset();
  elements.supplierId.value = "";
  if (state.users[0]) {
    elements.createdBy.value = getSelectedActor() || state.users[0]._id;
    elements.updatedBy.value = getSelectedActor() || state.users[0]._id;
  }
  elements.deleteSupplierBtn.classList.add("hidden");
}

function fillForm(supplier) {
  state.activeSupplierId = supplier._id;
  elements.formTitle.textContent = `Chỉnh sửa ${supplier.supplierCode}`;
  elements.supplierId.value = supplier._id;
  elements.supplierCode.value = supplier.supplierCode;
  elements.name.value = supplier.name;
  elements.contactPerson.value = supplier.contactPerson;
  elements.phone.value = supplier.phone;
  elements.email.value = supplier.email;
  elements.street.value = supplier.address.street;
  elements.district.value = supplier.address.district;
  elements.city.value = supplier.address.city;
  elements.taxCode.value = supplier.taxCode;
  elements.supplierStatus.value = supplier.status;
  elements.logo.value = supplier.logo || "";
  elements.notes.value = supplier.notes || "";
  elements.createdBy.value = supplier.createdBy;
  elements.updatedBy.value = supplier.updatedBy || getSelectedActor();
  elements.deleteSupplierBtn.classList.remove("hidden");
}

function collectFormData() {
  const actor = getSelectedActor();
  return {
    supplierCode: elements.supplierCode.value,
    name: elements.name.value,
    contactPerson: elements.contactPerson.value,
    phone: elements.phone.value,
    email: elements.email.value,
    address: {
      street: elements.street.value,
      district: elements.district.value,
      city: elements.city.value,
    },
    taxCode: elements.taxCode.value,
    status: elements.supplierStatus.value,
    logo: elements.logo.value,
    notes: elements.notes.value,
    createdBy: elements.createdBy.value || actor,
    updatedBy: elements.updatedBy.value || actor,
  };
}

async function loadUsers() {
  const result = await apiFetch("/api/users");
  state.users = result.data;
  renderUsers();
}

async function loadSuppliers() {
  const params = new URLSearchParams();
  if (state.filters.search) {
    params.set("search", state.filters.search);
  }
  if (state.filters.status !== "all") {
    params.set("status", state.filters.status);
  }
  const result = await apiFetch(`/api/suppliers?${params.toString()}`);
  state.suppliers = result.data;
  renderSuppliers();
}

async function loadStats() {
  const result = await apiFetch("/api/suppliers/stats");
  state.stats = result.data;
  renderStats();
}

async function refreshAll() {
  await Promise.all([loadUsers(), loadSuppliers(), loadStats()]);
  resetForm();
}

async function submitSupplierForm(event) {
  event.preventDefault();

  const payload = collectFormData();
  const supplierId = elements.supplierId.value;

  if (supplierId) {
    await apiFetch(`/api/suppliers/${supplierId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    showToast("Cap nhat nha cung cap thanh cong", "success");
  } else {
    await apiFetch("/api/suppliers", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showToast("Them nha cung cap thanh cong", "success");
  }

  await Promise.all([loadSuppliers(), loadStats()]);
  resetForm();
}

async function deleteSupplier(supplierId) {
  await apiFetch(`/api/suppliers/${supplierId}`, {
    method: "DELETE",
  });
  showToast("Da xoa nha cung cap", "success");
  await Promise.all([loadSuppliers(), loadStats()]);
  resetForm();
}

function handleTableClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const supplier = state.suppliers.find((item) => item._id === button.dataset.id);
  if (!supplier) {
    return;
  }

  const action = button.dataset.action;
  if (action === "edit") {
    fillForm(supplier);
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    return;
  }
  if (action === "delete") {
    deleteSupplier(supplier._id).catch(handleError);
    return;
  }
}

async function exportExcel() {
  const response = await fetch("/api/suppliers/export");
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Khong the xuat Excel");
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = "suppliers-export.xlsx";
  link.click();
  URL.revokeObjectURL(objectUrl);
}

function downloadTemplate() {
  const rows = [
    {
      supplierCode: "NCC999",
      name: "Cong ty dien tu mau",
      contactPerson: "Nguyen Van A",
      phone: "0912345678",
      email: "mau@example.com",
      street: "12 Nguyen Trai",
      district: "Thanh Xuan",
      city: "Ha Noi",
      taxCode: "0101234567",
      status: "active",
      logo: "",
      notes: "Du lieu mau de import",
      createdBy: state.users[0]?._id || "",
      updatedBy: state.users[0]?._id || "",
    },
  ];

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, sheet, "Template");
  XLSX.writeFile(workbook, "supplier-import-template.xlsx");
}

async function handleImportFile(event) {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
  const actor = getSelectedActor();
  const normalizedRows = rows.map((row) => ({
    supplierCode: row.supplierCode,
    name: row.name,
    contactPerson: row.contactPerson,
    phone: row.phone,
    email: row.email,
    address: {
      street: row.street,
      district: row.district,
      city: row.city,
    },
    taxCode: row.taxCode,
    status: row.status,
    logo: row.logo,
    notes: row.notes,
    createdBy: row.createdBy || actor,
    updatedBy: row.updatedBy || actor,
  }));

  const result = await apiFetch("/api/suppliers/import", {
    method: "POST",
    body: JSON.stringify({ rows: normalizedRows }),
  });

  const successCount = result.data.filter((item) => item.success).length;
  const failCount = result.data.length - successCount;
  showToast(`Import xong: ${successCount} thanh cong, ${failCount} that bai`, failCount ? "info" : "success");
  await Promise.all([loadSuppliers(), loadStats()]);
  event.target.value = "";
}

function applyQuickFilter(event) {
  const button = event.target.closest("[data-filter-status]");
  if (!button) {
    return;
  }

  document.querySelectorAll("[data-filter-status]").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  state.filters.status = button.dataset.filterStatus;
  elements.statusSelect.value = button.dataset.filterStatus;
  loadSuppliers().catch(handleError);
}

function handleError(error) {
  console.error(error);
  showToast(error.message || "Da co loi xay ra", "error");
}

function bindEvents() {
  elements.supplierForm.addEventListener("submit", (event) => {
    submitSupplierForm(event).catch(handleError);
  });

  elements.searchInput.addEventListener("input", (event) => {
    state.filters.search = event.target.value.trim();
    loadSuppliers().catch(handleError);
  });

  elements.statusSelect.addEventListener("change", (event) => {
    state.filters.status = event.target.value;
    document.querySelectorAll("[data-filter-status]").forEach((button) => {
      button.classList.toggle("active", button.dataset.filterStatus === event.target.value);
    });
    loadSuppliers().catch(handleError);
  });

  elements.supplierTableBody.addEventListener("click", handleTableClick);
  document.querySelector(".sidebar-card:last-child").addEventListener("click", applyQuickFilter);

  elements.resetFormBtn.addEventListener("click", resetForm);
  elements.refreshStatsBtn.addEventListener("click", () => loadStats().catch(handleError));
  elements.reloadDataBtn.addEventListener("click", () => refreshAll().catch(handleError));
  elements.deleteSupplierBtn.addEventListener("click", () => {
    if (state.activeSupplierId) {
      deleteSupplier(state.activeSupplierId).catch(handleError);
    }
  });
  elements.exportExcelBtn.addEventListener("click", () => exportExcel().catch(handleError));
  elements.downloadTemplateBtn.addEventListener("click", downloadTemplate);
  elements.importFileInput.addEventListener("change", (event) => {
    handleImportFile(event).catch(handleError);
  });
  elements.actorSelect.addEventListener("change", () => {
    elements.updatedBy.value = getSelectedActor();
    if (!elements.supplierId.value) {
      elements.createdBy.value = getSelectedActor();
    }
  });
}

async function initializeApp() {
  bindEvents();
  await refreshAll();
}

initializeApp().catch(handleError);
