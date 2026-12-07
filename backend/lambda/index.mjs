import crypto from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  BatchWriteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  ScanCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const TABLE_NAME = process.env.TABLE_NAME || "CarePointAppointments";
const BUCKET_NAME = process.env.BUCKET_NAME || "";
const REGION = process.env.AWS_REGION || "ap-southeast-2";
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

const ddbClient = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(ddbClient);
const s3Client = new S3Client({ region: REGION });

const ALLOWED_TRANSITIONS = {
  Booked: ["Confirmed", "Cancelled"],
  Confirmed: ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

const VALID_STATUSES = ["Booked", "Confirmed", "Completed", "Cancelled"];

const ALLOWED_CONTENT_TYPES = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
};

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    },
    body: JSON.stringify(body),
  };
}

function parseGroups(rawGroups) {
  if (Array.isArray(rawGroups)) {
    return rawGroups.map((g) => String(g).trim().toLowerCase());
  }
  if (typeof rawGroups === "string") {
    return rawGroups
      .replace(/^\[|\]$/g, "")
      .split(/[,\s]+/)
      .map((g) => g.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function getCallerContext(event) {
  const claims =
    event.requestContext?.authorizer?.jwt?.claims ||
    event.requestContext?.authorizer?.claims ||
    {};

  const groups = parseGroups(claims["cognito:groups"]);
  let role = "patient";
  if (groups.includes("admin")) role = "admin";
  else if (groups.includes("doctor")) role = "doctor";

  return {
    userId: claims.sub || "anonymous",
    email: claims.email || "",
    name: claims.name || claims.email || "User",
    role,
  };
}

function buildSlotPk(doctorKey, date, timeSlot) {
  const cleanDoctor = String(doctorKey || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  const cleanDate = String(date || "").trim();
  const cleanSlot = String(timeSlot || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  return `SLOT#${cleanDoctor}#${cleanDate}#${cleanSlot}`;
}

function getTodayIST() {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return now.toISOString().split("T")[0];
}

function parseJsonBody(event) {
  if (!event.body) return {};
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf8")
      : event.body;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function sanitizeAppointment(item) {
  if (!item) return null;
  const { pk: _pk, entityType: _entityType, slotPk: _slotPk, ...rest } = item;
  return rest;
}

async function listAllAppointments() {
  const items = [];
  let lastEvaluatedKey;

  do {
    const result = await docClient.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        FilterExpression: "entityType = :type",
        ExpressionAttributeValues: { ":type": "APPOINTMENT" },
        ExclusiveStartKey: lastEvaluatedKey,
      })
    );
    if (result.Items) {
      items.push(...result.Items);
    }
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return items;
}

async function handleListAppointments(event) {
  const query = event.queryStringParameters || {};
  const search = String(query.search || "").trim().toLowerCase();
  const statusFilter = String(query.status || "All").trim();
  const page = Number.parseInt(query.page || "1", 10);
  const limit = Number.parseInt(query.limit || "10", 10);

  if (Number.isNaN(page) || page < 1 || Number.isNaN(limit) || limit < 1) {
    return response(400, {
      message: "Pagination parameters page and limit cannot be negative or zero.",
    });
  }

  const cappedLimit = Math.min(limit, 50);
  const allItems = await listAllAppointments();

  allItems.sort((a, b) => {
    const dateCompare = String(b.createdAt || "").localeCompare(
      String(a.createdAt || "")
    );
    if (dateCompare !== 0) return dateCompare;
    return String(b.appointmentId || "").localeCompare(
      String(a.appointmentId || "")
    );
  });

  const stats = {
    total: allItems.length,
    booked: allItems.filter((a) => a.status === "Booked").length,
    confirmed: allItems.filter((a) => a.status === "Confirmed").length,
    completed: allItems.filter((a) => a.status === "Completed").length,
    cancelled: allItems.filter((a) => a.status === "Cancelled").length,
  };

  const filtered = allItems.filter((item) => {
    const matchesStatus =
      statusFilter === "All" || item.status === statusFilter;
    const matchesSearch =
      !search ||
      String(item.patientName || "").toLowerCase().includes(search) ||
      String(item.doctorName || "").toLowerCase().includes(search) ||
      String(item.appointmentId || "").toLowerCase().includes(search);
    return matchesStatus && matchesSearch;
  });

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / cappedLimit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * cappedLimit;
  const pagedItems = filtered
    .slice(start, start + cappedLimit)
    .map(sanitizeAppointment);

  return response(200, {
    items: pagedItems,
    totalFiltered,
    page: safePage,
    limit: cappedLimit,
    totalPages,
    stats,
  });
}

async function handleGetAppointment(appointmentId) {
  const result = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { pk: `APT#${appointmentId}` },
    })
  );

  if (!result.Item || result.Item.entityType !== "APPOINTMENT") {
    return response(404, { message: "Appointment not found." });
  }

  return response(200, sanitizeAppointment(result.Item));
}

async function handleCreateAppointment(event, caller) {
  const body = parseJsonBody(event);
  if (!body) {
    return response(400, { message: "Invalid JSON payload." });
  }

  const patientName = String(body.patientName || "").trim();
  const doctorName = String(body.doctorName || "").trim();
  const doctorId = String(body.doctorId || doctorName).trim();
  const date = String(body.date || "").trim();
  const timeSlot = String(body.timeSlot || "").trim();
  const fee = body.fee === undefined || body.fee === "" ? 0 : Number(body.fee);
  const idProofKey = body.idProofKey ? String(body.idProofKey).trim() : undefined;
  const idProofName = body.idProofName
    ? String(body.idProofName).trim()
    : undefined;

  if (!patientName || !doctorName || !date || !timeSlot) {
    return response(400, {
      message: "Patient name, doctor name, date, and time slot are required.",
    });
  }

  // Trap #2: No Negative
  if (!Number.isFinite(fee) || fee < 0) {
    return response(400, {
      message: "Consultation fee cannot be negative.",
    });
  }

  if (date < getTodayIST()) {
    return response(400, {
      message: "Appointment date cannot be in the past.",
    });
  }

  const appointmentId = `APT-${Date.now().toString().slice(-6)}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;
  const slotPk = buildSlotPk(doctorId, date, timeSlot);
  const createdAt = new Date().toISOString();

  const appointmentItem = {
    pk: `APT#${appointmentId}`,
    entityType: "APPOINTMENT",
    appointmentId,
    patientId: String(body.patientId || caller.userId),
    doctorId,
    patientName,
    doctorName,
    date,
    timeSlot,
    status: "Booked",
    fee,
    ...(idProofKey ? { idProofKey } : {}),
    ...(idProofName ? { idProofName } : {}),
    slotPk,
    createdAt,
  };

  try {
    // Trap #1: Atomic slot lock prevents double booking
    await docClient.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: TABLE_NAME,
              Item: {
                pk: slotPk,
                entityType: "SLOT_LOCK",
                appointmentId,
                doctorName,
                date,
                timeSlot,
                createdAt,
              },
              ConditionExpression: "attribute_not_exists(pk)",
            },
          },
          {
            Put: {
              TableName: TABLE_NAME,
              Item: appointmentItem,
              ConditionExpression: "attribute_not_exists(pk)",
            },
          },
        ],
      })
    );
  } catch (err) {
    if (err?.name === "TransactionCanceledException") {
      return response(409, { message: "Slot Not Available" });
    }
    throw err;
  }

  return response(201, sanitizeAppointment(appointmentItem));
}

async function handleUpdateAppointment(appointmentId, event, caller) {
  const body = parseJsonBody(event);
  if (!body) {
    return response(400, { message: "Invalid JSON payload." });
  }

  const existingResult = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { pk: `APT#${appointmentId}` },
    })
  );

  const existing = existingResult.Item;
  if (!existing || existing.entityType !== "APPOINTMENT") {
    return response(404, { message: "Appointment not found." });
  }

  const nextStatus =
    body.status !== undefined ? String(body.status).trim() : existing.status;

  if (!VALID_STATUSES.includes(nextStatus)) {
    return response(400, { message: `Invalid status: ${nextStatus}` });
  }

  // Trap #4: Status Flow — Booked -> Confirmed -> Completed / Cancelled (no jump)
  if (nextStatus !== existing.status) {
    const allowed = ALLOWED_TRANSITIONS[existing.status] || [];
    if (!allowed.includes(nextStatus)) {
      return response(400, {
        message: `Invalid status flow: cannot jump from ${existing.status} to ${nextStatus}.`,
      });
    }

    // Trap #3: Role check for confirming/completing appointments
    if (
      (nextStatus === "Confirmed" || nextStatus === "Completed") &&
      caller.role === "patient"
    ) {
      return response(403, {
        message: "Access Denied: only a doctor or admin can confirm or complete appointments.",
      });
    }
  }

  const nextPrescription =
    body.prescription !== undefined
      ? String(body.prescription).trim()
      : existing.prescription || "";

  // Trap #4: Prescription only after Confirmed
  if (
    nextPrescription &&
    nextStatus !== "Confirmed" &&
    nextStatus !== "Completed"
  ) {
    return response(400, {
      message: "Prescription can only be added after the appointment is Confirmed.",
    });
  }

  if (
    body.prescription !== undefined &&
    nextPrescription !== (existing.prescription || "") &&
    caller.role === "patient"
  ) {
    return response(403, {
      message: "Access Denied: only a doctor or admin can write prescriptions.",
    });
  }

  const nextFee =
    body.fee !== undefined && body.fee !== ""
      ? Number(body.fee)
      : existing.fee ?? 0;

  // Trap #2: No Negative
  if (!Number.isFinite(nextFee) || nextFee < 0) {
    return response(400, {
      message: "Consultation fee cannot be negative.",
    });
  }

  const nextPatientName =
    body.patientName !== undefined
      ? String(body.patientName).trim()
      : existing.patientName;
  const nextDoctorName =
    body.doctorName !== undefined
      ? String(body.doctorName).trim()
      : existing.doctorName;
  const nextDoctorId =
    body.doctorId !== undefined
      ? String(body.doctorId).trim()
      : body.doctorName !== undefined
      ? nextDoctorName
      : existing.doctorId;
  const nextDate =
    body.date !== undefined ? String(body.date).trim() : existing.date;
  const nextTimeSlot =
    body.timeSlot !== undefined
      ? String(body.timeSlot).trim()
      : existing.timeSlot;

  if (!nextPatientName || !nextDoctorName || !nextDate || !nextTimeSlot) {
    return response(400, {
      message: "Patient name, doctor name, date, and time slot are required.",
    });
  }

  const oldSlotPk =
    existing.slotPk ||
    buildSlotPk(existing.doctorId, existing.date, existing.timeSlot);
  const newSlotPk = buildSlotPk(nextDoctorId, nextDate, nextTimeSlot);

  const updatedItem = {
    ...existing,
    patientName: nextPatientName,
    doctorName: nextDoctorName,
    doctorId: nextDoctorId,
    date: nextDate,
    timeSlot: nextTimeSlot,
    status: nextStatus,
    fee: nextFee,
    prescription: nextPrescription || undefined,
    idProofKey:
      body.idProofKey !== undefined
        ? String(body.idProofKey).trim() || undefined
        : existing.idProofKey,
    idProofName:
      body.idProofName !== undefined
        ? String(body.idProofName).trim() || undefined
        : existing.idProofName,
    slotPk: newSlotPk,
    updatedAt: new Date().toISOString(),
  };

  // Remove undefined keys for DynamoDB
  Object.keys(updatedItem).forEach((k) => {
    if (updatedItem[k] === undefined) {
      delete updatedItem[k];
    }
  });

  const transactItems = [
    {
      Put: {
        TableName: TABLE_NAME,
        Item: updatedItem,
      },
    },
  ];

  // Release slot lock if Cancelled; otherwise swap lock if doctor/date/slot changed
  if (nextStatus === "Cancelled" && existing.status !== "Cancelled") {
    transactItems.push({
      Delete: {
        TableName: TABLE_NAME,
        Key: { pk: oldSlotPk },
      },
    });
  } else if (nextStatus !== "Cancelled" && newSlotPk !== oldSlotPk) {
    transactItems.push(
      {
        Delete: {
          TableName: TABLE_NAME,
          Key: { pk: oldSlotPk },
        },
      },
      {
        Put: {
          TableName: TABLE_NAME,
          Item: {
            pk: newSlotPk,
            entityType: "SLOT_LOCK",
            appointmentId,
            doctorName: nextDoctorName,
            date: nextDate,
            timeSlot: nextTimeSlot,
            createdAt: new Date().toISOString(),
          },
          ConditionExpression: "attribute_not_exists(pk)",
        },
      }
    );
  }

  try {
    await docClient.send(new TransactWriteCommand({ TransactItems: transactItems }));
  } catch (err) {
    if (err?.name === "TransactionCanceledException") {
      return response(409, { message: "Slot Not Available" });
    }
    throw err;
  }

  return response(200, sanitizeAppointment(updatedItem));
}

async function handleDeleteAppointment(appointmentId, caller) {
  if (caller.role !== "admin" && caller.role !== "doctor") {
    return response(403, {
      message: "Access Denied: only an admin or doctor can delete appointments.",
    });
  }

  const existingResult = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { pk: `APT#${appointmentId}` },
    })
  );

  const existing = existingResult.Item;
  if (!existing || existing.entityType !== "APPOINTMENT") {
    return response(404, { message: "Appointment not found." });
  }

  const slotPk =
    existing.slotPk ||
    buildSlotPk(existing.doctorId, existing.date, existing.timeSlot);

  const transactItems = [
    {
      Delete: {
        TableName: TABLE_NAME,
        Key: { pk: `APT#${appointmentId}` },
      },
    },
  ];

  if (existing.status !== "Cancelled") {
    transactItems.push({
      Delete: {
        TableName: TABLE_NAME,
        Key: { pk: slotPk },
      },
    });
  }

  await docClient.send(new TransactWriteCommand({ TransactItems: transactItems }));
  return response(200, { deleted: true, appointmentId });
}

async function handleCreateUploadUrl(event) {
  if (!BUCKET_NAME) {
    return response(500, {
      message: "S3 bucket is not configured on the Lambda function.",
    });
  }

  const body = parseJsonBody(event);
  if (!body) {
    return response(400, { message: "Invalid JSON payload." });
  }

  const fileName = String(body.fileName || "id-proof").trim();
  const contentType = String(body.contentType || "").trim().toLowerCase();
  const fileSize = Number(body.fileSize);

  const ext = ALLOWED_CONTENT_TYPES[contentType];
  if (!ext) {
    return response(400, {
      message: "Only PDF or JPG/JPEG files are allowed for ID Proof.",
    });
  }

  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return response(400, { message: "File size must be greater than 0 bytes." });
  }

  if (fileSize > MAX_UPLOAD_BYTES) {
    return response(400, {
      message: "ID Proof file size must be 2 MB or smaller.",
    });
  }

  const safeBase = fileName
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .slice(0, 40);
  const key = `id-proofs/${Date.now()}-${crypto
    .randomBytes(4)
    .toString("hex")}-${safeBase || "document"}.${ext}`;

  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
  return response(200, { uploadUrl, key });
}

async function handleGetViewUrl(event) {
  if (!BUCKET_NAME) {
    return response(500, {
      message: "S3 bucket is not configured on the Lambda function.",
    });
  }

  const key = String(event.queryStringParameters?.key || "").trim();
  if (!key || !key.startsWith("id-proofs/")) {
    return response(400, { message: "Invalid ID Proof file key." });
  }

  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });

  const viewUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
  return response(200, { viewUrl });
}

async function handleSeedAppointments(caller) {
  if (caller.role !== "admin") {
    return response(403, { message: "Access Denied" });
  }

  const doctors = [
    "Dr. Priya Das",
    "Dr. Rahul Mehta",
    "Dr. Neha Kapoor",
    "Dr. Vikram Rao",
    "Dr. Sneha Iyer",
  ];
  const slots = [
    "09:00 AM",
    "10:00 AM",
    "11:00 AM",
    "12:00 PM",
    "02:00 PM",
    "03:00 PM",
    "04:00 PM",
    "05:00 PM",
  ];
  const firstNames = [
    "Aarav",
    "Ananya",
    "Rohan",
    "Meera",
    "Kabir",
    "Diya",
    "Vivaan",
    "Ishita",
    "Arjun",
    "Neha",
  ];
  const lastNames = [
    "Sharma",
    "Roy",
    "Das",
    "Singh",
    "Ali",
    "Patel",
    "Verma",
    "Nair",
    "Kulkarni",
    "Joshi",
  ];

  const baseDate = new Date();
  const itemsToWrite = [];

  for (let i = 0; i < 200; i += 1) {
    const doctorName = doctors[i % doctors.length];
    const timeSlot = slots[Math.floor(i / doctors.length) % slots.length];
    const dayOffset = Math.floor(i / (doctors.length * slots.length)) + 10;
    const d = new Date(baseDate.getTime() + dayOffset * 86400000);
    const date = d.toISOString().split("T")[0];
    const patientName = `${firstNames[i % firstNames.length]} ${
      lastNames[Math.floor(i / 10) % lastNames.length]
    }`;
    const status = VALID_STATUSES[i % VALID_STATUSES.length];
    const appointmentId = `APT-SEED-${String(i + 1).padStart(4, "0")}`;
    const slotPk = buildSlotPk(doctorName, date, timeSlot);
    const createdAt = new Date(Date.now() - (i + 1) * 60000).toISOString();

    itemsToWrite.push({
      PutRequest: {
        Item: {
          pk: `APT#${appointmentId}`,
          entityType: "APPOINTMENT",
          appointmentId,
          patientId: `SEED-P-${i + 1}`,
          doctorId: doctorName,
          patientName,
          doctorName,
          date,
          timeSlot,
          status,
          fee: 500 + (i % 4) * 100,
          ...(status === "Confirmed" || status === "Completed"
            ? { prescription: "Tab Paracetamol 500mg SOS" }
            : {}),
          slotPk,
          createdAt,
        },
      },
    });

    if (status !== "Cancelled") {
      itemsToWrite.push({
        PutRequest: {
          Item: {
            pk: slotPk,
            entityType: "SLOT_LOCK",
            appointmentId,
            doctorName,
            date,
            timeSlot,
            createdAt,
          },
        },
      });
    }
  }

  for (let i = 0; i < itemsToWrite.length; i += 25) {
    const batch = itemsToWrite.slice(i, i + 25);
    await docClient.send(
      new BatchWriteCommand({
        RequestItems: {
          [TABLE_NAME]: batch,
        },
      })
    );
  }

  return response(201, { seeded: 200 });
}

export const handler = async (event) => {
  const method =
    event.requestContext?.http?.method || event.httpMethod || "GET";
  const rawPath = event.rawPath || event.path || "/";
  // Strip stage prefix if REST API (e.g., /prod/appointments -> /appointments)
  const path = rawPath.replace(/^\/(prod|dev|stage|v1)(?=\/)/, "");

  if (method === "OPTIONS") {
    return response(204, {});
  }

  const caller = getCallerContext(event);

  try {
    if (method === "GET" && path === "/appointments") {
      return await handleListAppointments(event);
    }

    if (method === "POST" && path === "/appointments") {
      return await handleCreateAppointment(event, caller);
    }

    const singleMatch = path.match(/^\/appointments\/([^/]+)$/);
    if (singleMatch) {
      const appointmentId = decodeURIComponent(singleMatch[1]);
      if (method === "GET") {
        return await handleGetAppointment(appointmentId);
      }
      if (method === "PUT") {
        return await handleUpdateAppointment(appointmentId, event, caller);
      }
      if (method === "DELETE") {
        return await handleDeleteAppointment(appointmentId, caller);
      }
    }

    if (method === "POST" && path === "/upload-url") {
      return await handleCreateUploadUrl(event);
    }

    if (method === "GET" && path === "/upload-url") {
      return await handleGetViewUrl(event);
    }

    if (method === "GET" && path === "/admin/overview") {
      if (caller.role !== "admin") {
        return response(403, { message: "Access Denied" });
      }
      return response(200, { ok: true, role: caller.role });
    }

    if (method === "POST" && path === "/admin/seed") {
      return await handleSeedAppointments(caller);
    }

    return response(404, { message: `Route not found: ${method} ${path}` });
  } catch (err) {
    console.error("Unhandled Lambda error:", err);
    return response(500, {
      message: err?.message || "Internal server error",
    });
  }
};
