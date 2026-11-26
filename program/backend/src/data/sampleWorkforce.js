import { Partner, Staff, StaffPresence } from "../model/Workforce.model.js";

export async function seedWorkforce(ownerId, date, projects, transaction) {
  const base = { ownerId, isDemo: true };
  const later = (days) => {
    const value = new Date(`${date}T12:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
  };
  const names = [
    "Bau-Vill Kft.",
    "Profi-Sziget Kft.",
    "Alu-Thermo Kft.",
    "Beton-Struktúra Kft.",
    "Scaffold System Kft.",
    "Gépész Partner Kft.",
    "Pillér Építő Kft.",
    "Forma Építésziroda",
  ];
  const trades = [
    "Épületvillamosság & Automatizálás",
    "Homlokzatburkolás & Hőszigetelés",
    "Nyílászárók & Függönyfal szerelés",
    "Betonszerkezetek",
    "Állványozás",
    "Épületgépészet",
    "Szerkezetépítés",
    "Tervezés",
  ];
  const partners = [];
  for (let i = 0; i < names.length; i++)
    partners.push(
      await Partner.create(
        {
          ...base,
          name: names[i],
          trade: trades[i],
          status: "active",
          contactPerson: "Bemutató kapcsolattartó",
          email: `partner${i + 1}@example.test`,
          contractNumber: `MINTA-${i + 1}`,
          contractStart: date,
          contractEnd: later(365),
          insuranceProvider: ["Generali", "Allianz", "Groupama"][i % 3],
          insuranceUntil: later(180),
          insuranceLimit: [200e6, 180e6, 120e6][i % 3],
          rating: ["A+", "A", "B+"][i % 3],
          deadlineRate: [98, 95, 89][i % 3],
          safetyIndex: [9.6, 9.1, 8.4][i % 3],
        },
        { transaction },
      ),
    );
  const duna = projects.find((item) => item.code === "PRJ-2025-04")?.id || null;
  const vaci = projects.find((item) => item.code === "PRJ-2024-11")?.id || null;
  const rows = [
    {
      name: "Kiss Zoltán",
      job: "Főépítésvezető",
      kind: "own",
      projectId: vaci,
      zone: "C épület, 4. emelet",
      arrival: "06:45",
      onsite: true,
    },
    {
      name: "Németh László",
      job: "Villanyszerelő mester",
      kind: "subcontractor",
      partnerId: partners[0].id,
      projectId: duna,
      zone: "C épület, 4. emelet",
      arrival: "07:10",
      onsite: true,
    },
    {
      name: "Balogh Tamás",
      job: "Zsaluzó ács, brigádvezető",
      kind: "own",
      projectId: vaci,
      zone: "Ótömb alapozás",
      qualification: "Magasban végzett munka oktatás",
      qualificationUntil: later(7),
      arrival: "06:30",
      onsite: true,
    },
    {
      name: "Lakatos Ferenc",
      job: "Gépkezelő · Darus",
      kind: "own",
      projectId: duna,
      zone: "8. toronydaru",
      leave: true,
    },
    {
      name: "Profi-Sziget Kft.",
      job: "12 fős homlokzati szigetelő brigád",
      kind: "subcontractor",
      partnerId: partners[1].id,
      entity: "team",
      teamSize: 12,
      projectId: duna,
      zone: "B szárny, A–8",
      arrival: "07:00",
      onsite: true,
    },
  ];
  for (let i = 0; i < 31; i++)
    rows.push({
      name: `Bemutató munkatárs ${String(i + 1).padStart(2, "0")}`,
      job: ["Kőműves", "Szerkezetépítő", "Festő"][i % 3],
      kind: "own",
      projectId: i % 2 ? duna : vaci,
      onsite: i < 24,
      arrival: i < 24 ? "07:00" : "",
    });
  for (let i = 0; i < 9; i++)
    rows.push({
      name: `Partner munkatársa ${String(i + 1).padStart(2, "0")}`,
      job: "Szakipari munkatárs",
      kind: "subcontractor",
      partnerId: partners[(i + 2) % 8].id,
      projectId: duna,
      onsite: i < 3,
      arrival: i < 3 ? "07:15" : "",
    });
  for (let i = 0; i < rows.length; i++) {
    const { onsite, leave, arrival = "", ...values } = rows[i];
    const staff = await Staff.create(
      {
        ...base,
        entity: "person",
        teamSize: 1,
        email: `munkatars${i + 1}@example.test`,
        ...values,
        createdAt: new Date(Date.now() + i),
      },
      { transaction },
    );
    await StaffPresence.create(
      {
        ...base,
        staffId: staff.id,
        date,
        kind: staff.kind,
        status: onsite ? "onsite" : leave ? "leave" : "offsite",
        arrival,
        headcount: onsite ? staff.teamSize : 0,
      },
      { transaction },
    );
  }
}
