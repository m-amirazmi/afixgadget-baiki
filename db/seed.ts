import "server-only";

import "dotenv/config";
import { createHmac } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { db, client } from "./index";
import {
  accounts,
  brands,
  categories,
  categoryScopes,
  models,
  outlets,
  shopSettings,
  users,
  type CategoryScope,
  type User,
} from "./schema";

const SHOP_SETTINGS_ID = "00000000-0000-4000-8000-000000000001";
const HQ_OUTLET_ID = "00000000-0000-4000-8000-000000000101";
const BRANCH_OUTLET_ID = "00000000-0000-4000-8000-000000000102";

const OWNER_USER_ID = "seed-user-owner";
const OWNER_EMAIL = process.env.SEED_OWNER_EMAIL ?? "owner@afixgadget.my";
const OWNER_PASSWORD = process.env.SEED_OWNER_PASSWORD ?? "Admin@12345";

const DEFAULT_MALAYSIAN_TNC = `1. DATA BACKUP: Customers are responsible for backing up all personal data prior to repair. AfixGadget is not liable for any data loss during diagnostics, software flashing, or hardware repair.
2. LIQUID & MOTHERBOARD DAMAGE: Devices exposed to liquid or severe impact carry inherent diagnostic risks. Additional faults discovered during disassembly will be quoted before proceeding.
3. SPARE PART WARRANTY: Replacement parts carry a 30-day warranty (90 days for premium grade screens/batteries) covering manufacturing defects only. Physical cracks, water ingress, tampered warranty seals, or third-party openings void warranty.
4. UNCOLLECTED DEVICES: Repaired or cancelled devices must be collected within 30 days of notification. Storage fees or disposal policies apply after 60 days.
5. DIAGNOSTIC FEE: Complex board-level diagnostics may incur a standard inspection fee if the customer declines the repair quote after teardown.`;

/**
 * Deterministic keyed HMAC-SHA256 hash for 4-digit staff PINs.
 * Preserves the unique index on `users.pin_hash` while preventing offline reversal.
 */
function hashStaffPin(pin: string): string {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error(`Invalid PIN format "${pin}": must be exactly 4 digits`);
  }
  const secret =
    process.env.BETTER_AUTH_SECRET ?? "baiki-pos-dev-pin-secret-change-me";
  return createHmac("sha256", secret).update(`pin:${pin}`).digest("hex");
}

interface SeedStaffInput {
  id: string;
  name: string;
  email: string;
  role: User["role"];
  pin: string;
  outletId: string;
}

const STARTER_STAFF: SeedStaffInput[] = [
  {
    id: OWNER_USER_ID,
    name: "AfixGadget Owner",
    email: OWNER_EMAIL,
    role: "OWNER",
    pin: "1111",
    outletId: HQ_OUTLET_ID,
  },
  {
    id: "seed-user-manager-hq",
    name: "Hafiz (HQ Manager)",
    email: "hafiz.mgr@afixgadget.my",
    role: "OUTLET_MANAGER",
    pin: "2222",
    outletId: HQ_OUTLET_ID,
  },
  {
    id: "seed-user-tech-hq",
    name: "Danish (Technician)",
    email: "danish.tech@afixgadget.my",
    role: "TECHNICIAN",
    pin: "3333",
    outletId: HQ_OUTLET_ID,
  },
  {
    id: "seed-user-frontdesk-hq",
    name: "Aina (Frontdesk)",
    email: "aina.desk@afixgadget.my",
    role: "FRONTDESK",
    pin: "4444",
    outletId: HQ_OUTLET_ID,
  },
  {
    id: "seed-user-tech-branch",
    name: "Syafiq (Branch Tech)",
    email: "syafiq.tech@afixgadget.my",
    role: "TECHNICIAN",
    pin: "5555",
    outletId: BRANCH_OUTLET_ID,
  },
];

interface SeedTaxonomyTree {
  name: string;
  slug: string;
  icon: string;
  sortOrder: number;
  scopes: CategoryScope["scope"][];
  brands: {
    name: string;
    slug: string;
    models: {
      name: string;
      slug: string;
    }[];
  }[];
}

const STARTER_TAXONOMY: SeedTaxonomyTree[] = [
  {
    name: "Smartphones",
    slug: "smartphones",
    icon: "Smartphone",
    sortOrder: 1,
    scopes: ["REPAIR", "POS"],
    brands: [
      {
        name: "Apple",
        slug: "apple",
        models: [
          { name: "iPhone 13", slug: "iphone-13" },
          { name: "iPhone 14 Pro Max", slug: "iphone-14-pro-max" },
          { name: "iPhone 15 Pro Max", slug: "iphone-15-pro-max" },
          { name: "iPhone 16 Pro Max", slug: "iphone-16-pro-max" },
        ],
      },
      {
        name: "Samsung",
        slug: "samsung",
        models: [
          { name: "Galaxy A54 5G", slug: "galaxy-a54-5g" },
          { name: "Galaxy S23 Ultra", slug: "galaxy-s23-ultra" },
          { name: "Galaxy S24 Ultra", slug: "galaxy-s24-ultra" },
        ],
      },
      {
        name: "Xiaomi",
        slug: "xiaomi",
        models: [
          { name: "Redmi Note 13 Pro 5G", slug: "redmi-note-13-pro-5g" },
          { name: "Xiaomi 14", slug: "xiaomi-14" },
        ],
      },
      {
        name: "OPPO",
        slug: "oppo",
        models: [
          { name: "Reno 11 5G", slug: "reno-11-5g" },
          { name: "A78 5G", slug: "a78-5g" },
        ],
      },
    ],
  },
  {
    name: "Tablets",
    slug: "tablets",
    icon: "Tablet",
    sortOrder: 2,
    scopes: ["REPAIR", "POS"],
    brands: [
      {
        name: "Apple",
        slug: "apple",
        models: [
          { name: "iPad 10th Gen", slug: "ipad-10th-gen" },
          { name: "iPad Air M2 11-inch", slug: "ipad-air-m2-11" },
          { name: "iPad Pro 11-inch", slug: "ipad-pro-11" },
        ],
      },
      {
        name: "Samsung",
        slug: "samsung",
        models: [{ name: "Galaxy Tab S9", slug: "galaxy-tab-s9" }],
      },
    ],
  },
  {
    name: "Laptops",
    slug: "laptops",
    icon: "Laptop",
    sortOrder: 3,
    scopes: ["REPAIR", "POS"],
    brands: [
      {
        name: "Apple",
        slug: "apple",
        models: [
          { name: "MacBook Air M1 (A2337)", slug: "macbook-air-m1-a2337" },
          { name: "MacBook Air M2 (A2681)", slug: "macbook-air-m2-a2681" },
          { name: "MacBook Pro 14-inch", slug: "macbook-pro-14" },
        ],
      },
      {
        name: "ASUS",
        slug: "asus",
        models: [
          { name: "ROG Zephyrus G14", slug: "rog-zephyrus-g14" },
          { name: "VivoBook 15", slug: "vivobook-15" },
        ],
      },
    ],
  },
  {
    name: "Smartwatches",
    slug: "smartwatches",
    icon: "Watch",
    sortOrder: 4,
    scopes: ["REPAIR", "POS"],
    brands: [
      {
        name: "Apple",
        slug: "apple",
        models: [
          { name: "Apple Watch SE (2nd Gen)", slug: "apple-watch-se-2" },
          { name: "Apple Watch Series 9", slug: "apple-watch-series-9" },
        ],
      },
    ],
  },
  {
    name: "Chargers & Cables",
    slug: "chargers-cables",
    icon: "Cable",
    sortOrder: 5,
    scopes: ["POS"],
    brands: [
      { name: "Apple", slug: "apple", models: [] },
      { name: "UGREEN", slug: "ugreen", models: [] },
      { name: "Anker", slug: "anker", models: [] },
      { name: "McDodo", slug: "mcdodo", models: [] },
    ],
  },
  {
    name: "Cases & Screen Protectors",
    slug: "cases-screen-protectors",
    icon: "ShieldCheck",
    sortOrder: 6,
    scopes: ["POS"],
    brands: [
      { name: "Spigen", slug: "spigen", models: [] },
      { name: "Universal / OEM", slug: "universal-oem", models: [] },
    ],
  },
  {
    name: "Spare Parts",
    slug: "spare-parts",
    icon: "Wrench",
    sortOrder: 7,
    scopes: ["REPAIR"],
    brands: [
      {
        name: "Original / Service Pack",
        slug: "original-service-pack",
        models: [],
      },
      { name: "OEM / Aftermarket", slug: "oem-aftermarket", models: [] },
    ],
  },
];

async function seed() {
  console.log("Seeding Baiki POS database...");
  const hashedOwnerPassword = await hashPassword(OWNER_PASSWORD);

  await db.transaction(async (tx) => {
    // 1. Shop Settings (single master row)
    await tx
      .insert(shopSettings)
      .values({
        id: SHOP_SETTINGS_ID,
        shopName: "AfixGadget",
        registrationNo: "202303123456 (TR0123456-X)",
        phone: "+60 11-1234 5678",
        email: "admin@afixgadget.my",
        receiptHeader: "AFIXGADGET — Smartphone & Gadget Repair Specialist",
        receiptFooter:
          "Thank you for choosing AfixGadget! Scan QR code to track your repair.",
        tncContent: DEFAULT_MALAYSIAN_TNC,
      })
      .onConflictDoUpdate({
        target: shopSettings.id,
        set: {
          shopName: "AfixGadget",
          registrationNo: "202303123456 (TR0123456-X)",
          phone: "+60 11-1234 5678",
          email: "admin@afixgadget.my",
          receiptHeader: "AFIXGADGET — Smartphone & Gadget Repair Specialist",
          receiptFooter:
            "Thank you for choosing AfixGadget! Scan QR code to track your repair.",
          tncContent: DEFAULT_MALAYSIAN_TNC,
        },
      });

    // 2. Outlets (HQ + Branch)
    const starterOutlets = [
      {
        id: HQ_OUTLET_ID,
        name: "AfixGadget HQ (Dungun)",
        address: "Lot 12, Jalan Baru Pak Sabah, 23000 Dungun, Terengganu",
        phone: "+60 11-1234 5678",
        receiptHeader: null,
        receiptFooter: null,
        isHq: true,
        status: "ACTIVE" as const,
      },
      {
        id: BRANCH_OUTLET_ID,
        name: "AfixGadget Paka",
        address: "No. 8, Pusat Niaga Paka, 23100 Paka, Terengganu",
        phone: "+60 11-2345 6789",
        receiptHeader: "AFIXGADGET PAKA BRANCH",
        receiptFooter: null,
        isHq: false,
        status: "ACTIVE" as const,
      },
    ];

    for (const outlet of starterOutlets) {
      await tx
        .insert(outlets)
        .values(outlet)
        .onConflictDoUpdate({
          target: outlets.id,
          set: {
            name: outlet.name,
            address: outlet.address,
            phone: outlet.phone,
            receiptHeader: outlet.receiptHeader,
            receiptFooter: outlet.receiptFooter,
            isHq: outlet.isHq,
            status: outlet.status,
          },
        });
    }

    // 3. Staff Users & Better Auth Credential Account for Owner
    for (const staff of STARTER_STAFF) {
      const pinHash = hashStaffPin(staff.pin);

      await tx
        .insert(users)
        .values({
          id: staff.id,
          name: staff.name,
          email: staff.email,
          emailVerified: true,
          role: staff.role,
          pinHash,
          outletId: staff.outletId,
          status: "ACTIVE",
        })
        .onConflictDoUpdate({
          target: users.id,
          set: {
            name: staff.name,
            email: staff.email,
            emailVerified: true,
            role: staff.role,
            pinHash,
            outletId: staff.outletId,
            status: "ACTIVE",
          },
        });
    }

    await tx
      .insert(accounts)
      .values({
        id: "seed-account-owner",
        accountId: OWNER_USER_ID,
        providerId: "credential",
        userId: OWNER_USER_ID,
        password: hashedOwnerPassword,
      })
      .onConflictDoUpdate({
        target: accounts.id,
        set: {
          accountId: OWNER_USER_ID,
          providerId: "credential",
          userId: OWNER_USER_ID,
          password: hashedOwnerPassword,
        },
      });

    // 4. Taxonomy: Categories -> Scopes -> Brands -> Models
    // Note: logoKey ("taxonomy/brands/<slug>.webp") and imageKey ("taxonomy/models/<slug>.webp")
    // remain null until assets are uploaded to RustFS.
    for (const cat of STARTER_TAXONOMY) {
      const [upsertedCategory] = await tx
        .insert(categories)
        .values({
          name: cat.name,
          slug: cat.slug,
          icon: cat.icon,
          sortOrder: cat.sortOrder,
          status: "ACTIVE",
        })
        .onConflictDoUpdate({
          target: categories.slug,
          set: {
            name: cat.name,
            icon: cat.icon,
            sortOrder: cat.sortOrder,
            status: "ACTIVE",
          },
        })
        .returning({ id: categories.id });

      for (const scope of cat.scopes) {
        await tx
          .insert(categoryScopes)
          .values({
            categoryId: upsertedCategory.id,
            scope,
          })
          .onConflictDoNothing({
            target: [categoryScopes.categoryId, categoryScopes.scope],
          });
      }

      for (const brand of cat.brands) {
        const [upsertedBrand] = await tx
          .insert(brands)
          .values({
            categoryId: upsertedCategory.id,
            name: brand.name,
            slug: brand.slug,
            logoKey: null,
            status: "ACTIVE",
          })
          .onConflictDoUpdate({
            target: [brands.categoryId, brands.slug],
            set: {
              name: brand.name,
              status: "ACTIVE",
            },
          })
          .returning({ id: brands.id });

        for (const model of brand.models) {
          await tx
            .insert(models)
            .values({
              brandId: upsertedBrand.id,
              name: model.name,
              slug: model.slug,
              imageKey: null,
              status: "ACTIVE",
            })
            .onConflictDoUpdate({
              target: [models.brandId, models.slug],
              set: {
                name: model.name,
                status: "ACTIVE",
              },
            });
        }
      }
    }
  });

  console.log("Seed completed successfully.\n");
  console.table(
    STARTER_STAFF.map((s) => ({
      name: s.name,
      role: s.role,
      email: s.email,
      pin: s.pin,
      outlet: s.outletId === HQ_OUTLET_ID ? "HQ (Dungun)" : "Paka Branch",
    })),
  );
  console.log(`Owner Login -> ${OWNER_EMAIL} / ${OWNER_PASSWORD}`);
}

seed()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
  });
