import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { BatchWriteCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

const TABLE_NAME = process.env.TABLE_NAME || "CarePointAppointments";
const REGION = process.env.AWS_REGION || "ap-southeast-2";

const client = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(client);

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
const statuses = ["Booked", "Confirmed", "Completed", "Cancelled"];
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

function buildSlotPk(doctorName, date, timeSlot) {
  return `SLOT#${doctorName.trim().toLowerCase().replace(/\s+/g, "-")}#${date}#${timeSlot
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")}`;
}

async function seed() {
  const baseDate = new Date();
  const requests = [];

  for (let i = 0; i < 200; i += 1) {
    const doctorName = doctors[i % doctors.length];
    const timeSlot = slots[Math.floor(i / doctors.length) % slots.length];
    const dayOffset = Math.floor(i / (doctors.length * slots.length)) + 10;
    const date = new Date(baseDate.getTime() + dayOffset * 86400000)
      .toISOString()
      .split("T")[0];
    const patientName = `${firstNames[i % firstNames.length]} ${
      lastNames[Math.floor(i / 10) % lastNames.length]
    }`;
    const status = statuses[i % statuses.length];
    const appointmentId = `APT-SEED-${String(i + 1).padStart(4, "0")}`;
    const slotPk = buildSlotPk(doctorName, date, timeSlot);
    const createdAt = new Date(Date.now() - (i + 1) * 60000).toISOString();

    requests.push({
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
      requests.push({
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

  for (let i = 0; i < requests.length; i += 25) {
    const batch = requests.slice(i, i + 25);
    await docClient.send(
      new BatchWriteCommand({
        RequestItems: { [TABLE_NAME]: batch },
      })
    );
  }

  console.log(`Seeded 200 appointments into ${TABLE_NAME} (${REGION}).`);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
