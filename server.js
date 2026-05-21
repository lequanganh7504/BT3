const http = require("http");
const url = require("url");
const fs = require("fs");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");
const XLSX = require("xlsx");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(__dirname, ".env"));

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || "supplier_electronics";
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

let client;
let database;

function createError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function connectDatabase() {
  if (!MONGODB_URI) {
    throw new Error("Missing MONGODB_URI environment variable");
  }

  client = new MongoClient(MONGODB_URI);
  await client.connect();
  database = client.db(DB_NAME);
}

function getCollection(name) {
  if (!database) {
    throw createError(500, "Database is not connected");
  }
  return database.collection(name);
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function sendBinary(response, statusCode, data, contentType, fileName) {
  response.writeHead(statusCode, {
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Content-Length": data.length,
  });
  response.end(data);
}

function normalizePathname(pathname) {
  return pathname === "/" ? "index.html" : pathname.replace(/^[/\\]+/, "");
}

function serveStaticFile(requestPath, response) {
  const safePath = path
    .normalize(requestPath)
    .replace(/^(\.\.[/\\])+/, "")
    .replace(/^[/\\]+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(response, 403, { message: "Access denied" });
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendJson(response, 404, { message: "File not found" });
        return;
      }
      sendJson(response, 500, { message: "Unable to read static file" });
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
    });
    response.end(content);
  });
}

function serveVendorFile(response, filePath) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(response, 404, { message: "Vendor file not found" });
      return;
    }

    response.writeHead(200, {
      "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
    });
    response.end(content);
  });
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk.toString();

      if (body.length > 5 * 1024 * 1024) {
        reject(createError(413, "Request body is too large"));
        request.destroy();
      }
    });

    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(createError(400, "Invalid JSON payload"));
      }
    });

    request.on("error", () => {
      reject(createError(400, "Failed to read request body"));
    });
  });
}

function toObjectId(id, fieldName = "id") {
  if (!id || !ObjectId.isValid(id)) {
    throw createError(400, `Invalid ${fieldName}`);
  }
  return new ObjectId(id);
}

function sanitizeUser(document) {
  if (!document) {
    return null;
  }

  return {
    _id: document._id.toString(),
    displayName: document.displayName,
    email: document.email,
    role: document.role,
    isActive: Boolean(document.isActive),
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

function sanitizeSupplier(document) {
  return {
    _id: document._id.toString(),
    supplierCode: document.supplierCode,
    name: document.name,
    contactPerson: document.contactPerson,
    phone: document.phone,
    email: document.email,
    address: {
      street: document.address?.street || "",
      district: document.address?.district || "",
      city: document.address?.city || "",
    },
    taxCode: document.taxCode,
    notes: document.notes || "",
    status: document.status,
    isDeleted: Boolean(document.isDeleted),
    logo: document.logo || "",
    createdBy: document.createdBy ? document.createdBy.toString() : "",
    updatedBy: document.updatedBy ? document.updatedBy.toString() : "",
    createdByName: document.createdByName || "",
    updatedByName: document.updatedByName || "",
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validatePhone(phone) {
  return /^(\+84|0)[0-9]{9,10}$/.test(phone);
}

function validateTaxCode(taxCode) {
  return /^[0-9]{10}(-[0-9]{3})?$/.test(taxCode);
}

function normalizeSupplierPayload(payload) {
  const supplier = {
    supplierCode: String(payload.supplierCode || "").trim().toUpperCase(),
    name: String(payload.name || "").trim(),
    contactPerson: String(payload.contactPerson || "").trim(),
    phone: String(payload.phone || "").trim(),
    email: String(payload.email || "").trim().toLowerCase(),
    address: {
      street: String(payload.address?.street || "").trim(),
      district: String(payload.address?.district || "").trim(),
      city: String(payload.address?.city || "").trim(),
    },
    taxCode: String(payload.taxCode || "").trim(),
    notes: String(payload.notes || "").trim(),
    status: payload.status === "inactive" ? "inactive" : "active",
    isDeleted: Boolean(payload.isDeleted),
    logo: String(payload.logo || "").trim(),
    createdBy: String(payload.createdBy || "").trim(),
    updatedBy: String(payload.updatedBy || "").trim(),
  };

  if (!supplier.supplierCode) {
    throw createError(400, "Supplier code is required");
  }
  if (!supplier.name || supplier.name.length < 2 || supplier.name.length > 150) {
    throw createError(400, "Supplier name must be between 2 and 150 characters");
  }
  if (!supplier.contactPerson || supplier.contactPerson.length > 100) {
    throw createError(400, "Contact person is required and must be under 100 characters");
  }
  if (!validatePhone(supplier.phone)) {
    throw createError(400, "Phone number is invalid");
  }
  if (!validateEmail(supplier.email)) {
    throw createError(400, "Email is invalid");
  }
  if (!supplier.address.street || !supplier.address.district || !supplier.address.city) {
    throw createError(400, "Address fields are required");
  }
  if (!validateTaxCode(supplier.taxCode)) {
    throw createError(400, "Tax code is invalid");
  }
  if (supplier.notes.length > 2000) {
    throw createError(400, "Notes cannot exceed 2000 characters");
  }
  if (!supplier.createdBy) {
    throw createError(400, "Created by user is required");
  }

  return supplier;
}

async function ensureUserExists(userId, fieldName) {
  const users = getCollection("users");
  const objectId = toObjectId(userId, fieldName);
  const user = await users.findOne({ _id: objectId, isActive: { $ne: false } });

  if (!user) {
    throw createError(400, `${fieldName} does not exist`);
  }

  return objectId;
}

async function listUsers() {
  const users = getCollection("users");
  const documents = await users.find({}).sort({ displayName: 1 }).toArray();
  return documents.map(sanitizeUser);
}

async function getSupplierList(query) {
  const suppliers = getCollection("suppliers");
  const search = String(query.search || "").trim();
  const status = String(query.status || "").trim();
  const filter = {};

  if (status === "active" || status === "inactive") {
    filter.status = status;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { supplierCode: regex },
      { name: regex },
      { contactPerson: regex },
      { phone: regex },
      { email: regex },
      { taxCode: regex },
      { "address.city": regex },
      { "address.district": regex },
    ];
  }

  const documents = await suppliers
    .aggregate([
      { $match: filter },
      {
        $lookup: {
          from: "users",
          localField: "createdBy",
          foreignField: "_id",
          as: "createdUser",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "updatedBy",
          foreignField: "_id",
          as: "updatedUser",
        },
      },
      {
        $addFields: {
          createdByName: { $ifNull: [{ $arrayElemAt: ["$createdUser.displayName", 0] }, ""] },
          updatedByName: { $ifNull: [{ $arrayElemAt: ["$updatedUser.displayName", 0] }, ""] },
        },
      },
      { $sort: { updatedAt: -1, createdAt: -1 } },
    ])
    .toArray();

  return documents.map(sanitizeSupplier);
}

async function getSupplierStats() {
  const suppliers = getCollection("suppliers");
  const [summary] = await suppliers
    .aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: {
            $sum: {
              $cond: [{ $eq: ["$status", "active"] }, 1, 0],
            },
          },
          inactive: {
            $sum: {
              $cond: [{ $eq: ["$status", "inactive"] }, 1, 0],
            },
          },
        },
      },
    ])
    .toArray();

  const cities = await suppliers
    .aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: "$address.city", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 5 },
    ])
    .toArray();

  const recentUpdates = await suppliers
    .find({ isDeleted: { $ne: true } }, { projection: { name: 1, updatedAt: 1, status: 1 } })
    .sort({ updatedAt: -1 })
    .limit(5)
    .toArray();

  return {
    total: summary?.total || 0,
    active: summary?.active || 0,
    inactive: summary?.inactive || 0,
    topCities: cities.map((item) => ({
      city: item._id || "Chưa rõ",
      count: item.count,
    })),
    recentUpdates: recentUpdates.map((item) => ({
      _id: item._id.toString(),
      name: item.name,
      status: item.status,
      updatedAt: item.updatedAt,
    })),
  };
}

async function createSupplier(payload) {
  const suppliers = getCollection("suppliers");
  const supplier = normalizeSupplierPayload(payload);
  const existingCode = await suppliers.findOne({ supplierCode: supplier.supplierCode });

  if (existingCode) {
    throw createError(409, "Supplier code already exists");
  }

  const existingTaxCode = await suppliers.findOne({ taxCode: supplier.taxCode, isDeleted: { $ne: true } });
  if (existingTaxCode) {
    throw createError(409, "Tax code already exists");
  }

  const now = new Date();
  const createdBy = await ensureUserExists(supplier.createdBy, "createdBy");
  const updatedBy = supplier.updatedBy
    ? await ensureUserExists(supplier.updatedBy, "updatedBy")
    : createdBy;

  const document = {
    supplierCode: supplier.supplierCode,
    name: supplier.name,
    contactPerson: supplier.contactPerson,
    phone: supplier.phone,
    email: supplier.email,
    address: supplier.address,
    taxCode: supplier.taxCode,
    notes: supplier.notes,
    status: supplier.status,
    isDeleted: supplier.isDeleted,
    logo: supplier.logo,
    createdBy,
    updatedBy,
    createdAt: now,
    updatedAt: now,
  };

  const result = await suppliers.insertOne(document);
  const created = await suppliers.findOne({ _id: result.insertedId });
  return sanitizeSupplier(created);
}

async function updateSupplier(id, payload) {
  const suppliers = getCollection("suppliers");
  const supplier = normalizeSupplierPayload(payload);
  const supplierId = toObjectId(id);

  const conflictCode = await suppliers.findOne({
    _id: { $ne: supplierId },
    supplierCode: supplier.supplierCode,
  });

  if (conflictCode) {
    throw createError(409, "Supplier code already exists");
  }

  const conflictTaxCode = await suppliers.findOne({
    _id: { $ne: supplierId },
    taxCode: supplier.taxCode,
    isDeleted: { $ne: true },
  });

  if (conflictTaxCode) {
    throw createError(409, "Tax code already exists");
  }

  const createdBy = await ensureUserExists(supplier.createdBy, "createdBy");
  const updatedBy = supplier.updatedBy
    ? await ensureUserExists(supplier.updatedBy, "updatedBy")
    : createdBy;

  const result = await suppliers.findOneAndUpdate(
    { _id: supplierId },
    {
      $set: {
        supplierCode: supplier.supplierCode,
        name: supplier.name,
        contactPerson: supplier.contactPerson,
        phone: supplier.phone,
        email: supplier.email,
        address: supplier.address,
        taxCode: supplier.taxCode,
        notes: supplier.notes,
        status: supplier.status,
        isDeleted: supplier.isDeleted,
        logo: supplier.logo,
        createdBy,
        updatedBy,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!result) {
    throw createError(404, "Supplier not found");
  }

  return sanitizeSupplier(result);
}

async function deleteSupplier(id) {
  const suppliers = getCollection("suppliers");
  const supplierId = toObjectId(id);
  const existing = await suppliers.findOne({ _id: supplierId });

  if (!existing) {
    throw createError(404, "Supplier not found");
  }

  await suppliers.deleteOne({ _id: supplierId });

  return sanitizeSupplier(existing);
}

async function importSuppliers(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw createError(400, "Import data is empty");
  }

  const results = [];
  for (const row of rows) {
    try {
      const supplier = await createSupplier(row);
      results.push({ success: true, supplierCode: supplier.supplierCode, supplier });
    } catch (error) {
      results.push({
        success: false,
        supplierCode: row.supplierCode || "",
        message: error.message,
      });
    }
  }
  return results;
}

async function exportSuppliers() {
  const suppliers = await getSupplierList({});
  const rows = suppliers.map((item) => ({
    supplierCode: item.supplierCode,
    name: item.name,
    contactPerson: item.contactPerson,
    phone: item.phone,
    email: item.email,
    street: item.address.street,
    district: item.address.district,
    city: item.address.city,
    taxCode: item.taxCode,
    status: item.status,
    isDeleted: item.isDeleted ? "Yes" : "No",
    logo: item.logo,
    notes: item.notes,
    createdBy: item.createdByName,
    updatedBy: item.updatedByName,
    createdAt: item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : "",
    updatedAt: item.updatedAt ? new Date(item.updatedAt).toLocaleString("vi-VN") : "",
  }));

  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Suppliers");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

async function handleApiRequest(request, response, pathname, query) {
  if (request.method === "GET" && pathname === "/api/health") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  if (request.method === "GET" && pathname === "/api/users") {
    const users = await listUsers();
    sendJson(response, 200, { data: users });
    return;
  }

  if (request.method === "GET" && pathname === "/api/suppliers") {
    const suppliers = await getSupplierList(query);
    sendJson(response, 200, { data: suppliers });
    return;
  }

  if (request.method === "GET" && pathname === "/api/suppliers/stats") {
    const stats = await getSupplierStats();
    sendJson(response, 200, { data: stats });
    return;
  }

  if (request.method === "POST" && pathname === "/api/suppliers") {
    const payload = await readJsonBody(request);
    const supplier = await createSupplier(payload);
    sendJson(response, 201, { message: "Supplier created", data: supplier });
    return;
  }

  if (request.method === "POST" && pathname === "/api/suppliers/import") {
    const payload = await readJsonBody(request);
    const results = await importSuppliers(payload.rows);
    sendJson(response, 200, { message: "Import completed", data: results });
    return;
  }

  if (request.method === "GET" && pathname === "/api/suppliers/export") {
    const fileBuffer = await exportSuppliers();
    sendBinary(
      response,
      200,
      fileBuffer,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "suppliers-export.xlsx"
    );
    return;
  }

  const supplierIdMatch = pathname.match(/^\/api\/suppliers\/([a-f0-9]{24})$/i);
  if (supplierIdMatch && request.method === "PUT") {
    const payload = await readJsonBody(request);
    const supplier = await updateSupplier(supplierIdMatch[1], payload);
    sendJson(response, 200, { message: "Supplier updated", data: supplier });
    return;
  }

  if (supplierIdMatch && request.method === "DELETE") {
    const supplier = await deleteSupplier(supplierIdMatch[1]);
    sendJson(response, 200, { message: "Supplier deleted", data: supplier });
    return;
  }

  sendJson(response, 404, { message: "API route not found" });
}

async function requestListener(request, response) {
  const parsedUrl = url.parse(request.url, true);
  const pathname = parsedUrl.pathname || "/";

  try {
    if (pathname === "/vendor/xlsx.full.min.js") {
      serveVendorFile(response, path.join(__dirname, "node_modules", "xlsx", "dist", "xlsx.full.min.js"));
      return;
    }

    if (pathname.startsWith("/api/")) {
      await handleApiRequest(request, response, pathname, parsedUrl.query);
      return;
    }

    serveStaticFile(normalizePathname(pathname), response);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    sendJson(response, statusCode, {
      message: error.message || "Internal server error",
    });
  }
}

async function startServer() {
  await connectDatabase();
  const server = http.createServer(requestListener);
  server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Unable to start server:", error);
  process.exit(1);
});
