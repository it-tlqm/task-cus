import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/server/db";
import type { SessionUser } from "../src/server/auth";
import {
  DEFAULT_UI_CONFIG,
  findMiniappByPathIn,
  findPageTitle,
  mergeUiConfig,
  sanitizeUiConfigOverrides,
  type UiConfigOverrides,
} from "../src/config/ui-default";
import {
  loadResolvedUiConfig,
  loadUiConfigOverrides,
  resetUiConfig,
  saveUiConfigOverrides,
} from "../src/server/ui-config";

let pass = 0;
let fail = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${label}${ok || detail === undefined ? "" : ` — ${JSON.stringify(detail)}`}`);
  if (ok) pass++;
  else fail++;
}
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

async function main() {
  console.log("=== Cấu hình mặc định ===");
  check("Có đủ ứng dụng", DEFAULT_UI_CONFIG.apps.length === 13, DEFAULT_UI_CONFIG.apps.length);
  check("Có đủ nhóm", DEFAULT_UI_CONFIG.categories.length === 4);
  check("Mọi app có menu", DEFAULT_UI_CONFIG.apps.every((app) => app.nav.length > 0));
  check("Có tên trang Quản trị giao diện", DEFAULT_UI_CONFIG.pageTitles["/admin/ui"] === "Cấu hình giao diện");
  check(
    "Quản trị có menu Giao diện",
    (DEFAULT_UI_CONFIG.apps.find((app) => app.id === "quan-tri")?.nav || []).some(
      (item) => item.href === "/admin/ui"
    )
  );

  console.log("\n=== Gộp cấu hình ===");
  const overrides: UiConfigOverrides = {
    version: 1,
    branding: { unitName: "Đơn vị thử nghiệm", tagline: "Không gian thử" },
    store: { title: "Kho thử", description: "Mô tả thử" },
    categories: { "nghiep-vu": { label: "Nghiệp vụ thử" } },
    apps: {
      "giao-ban": {
        name: "Giao ban thử",
        description: "Mô tả giao ban thử",
        accent: "teal",
        icon: "activity",
        order: 0,
        nav: {
          "/v5/giao-ban/nhap": { label: "Nhập thử", shortLabel: "Nhập", order: 0 },
          "/v5/giao-ban": { hidden: true },
        },
      },
      "ke-hoach": { hidden: true },
    },
    pageTitles: { "/v5": "Tổng quan thử" },
  };
  const merged = mergeUiConfig(overrides);
  check("Đổi tên đơn vị", merged.branding.unitName === "Đơn vị thử nghiệm");
  check("Đổi tên Store", merged.store.title === "Kho thử");
  check("Đổi tên nhóm", merged.categories.find((c) => c.id === "nghiep-vu")?.label === "Nghiệp vụ thử");
  const giaoBan = merged.apps.find((app) => app.id === "giao-ban");
  check("Đổi tên app", giaoBan?.name === "Giao ban thử");
  check("Đổi màu/icon app", giaoBan?.accent === "teal" && giaoBan?.icon === "activity");
  check("Ẩn mục menu", !giaoBan?.nav.some((item) => item.href === "/v5/giao-ban"));
  check("Đổi nhãn menu", giaoBan?.nav.some((item) => item.href === "/v5/giao-ban/nhap" && item.label === "Nhập thử"));
  check("Ẩn app khỏi danh sách", !merged.apps.some((app) => app.id === "ke-hoach"));
  check("Đổi tên trang", merged.pageTitles["/v5"] === "Tổng quan thử");
  check("App đổi thứ tự lên đầu", merged.apps[0]?.id === "giao-ban", merged.apps[0]?.id);
  check(
    "Tìm app theo URL sau khi đổi tên",
    findMiniappByPathIn(merged.apps, "/v5/giao-ban/nhap")?.id === "giao-ban"
  );
  check("Tìm tên trang theo prefix", findPageTitle(merged.pageTitles, "/v5/giao-ban") === "Số liệu giao ban");

  console.log("\n=== Chặn dữ liệu xấu ===");
  const bad = sanitizeUiConfigOverrides({
    version: 1,
    apps: {
      "khong-ton-tai": { name: "X" },
      "giao-ban": {
        accent: "pink",
        icon: "khong-co",
        category: "sai",
        nav: { "/khong-ton-tai": { label: "X" } },
      },
    },
    pageTitles: { "/khong-ton-tai": "X" },
  });
  check("Bỏ app lạ", !bad.apps?.["khong-ton-tai"]);
  check("Bỏ màu/icon/nhóm sai", !bad.apps?.["giao-ban"]?.accent && !bad.apps?.["giao-ban"]?.icon && !bad.apps?.["giao-ban"]?.category);
  check("Bỏ menu lạ", !bad.apps?.["giao-ban"]?.nav);
  check("Bỏ tên trang lạ", !bad.pageTitles?.["/khong-ton-tai"]);

  console.log("\n=== Lưu / đọc CSDL local ===");
  const account = await prisma.account.findFirst({
    where: { status: "ACTIVE", person: { status: "ACTIVE" } },
    include: { person: true },
    orderBy: { username: "asc" },
  });
  if (!account) {
    console.log("[SKIP] CSDL local chưa có tài khoản");
  } else {
    const user: SessionUser = {
      id: account.id,
      personId: account.personId,
      username: account.username,
      fullName: account.person.fullName,
      role: "SYSTEM_ADMIN",
      scopeType: "ORGANIZATION",
      scopeUnitId: null,
      permissions: ["system.config"],
    };
    const key = "ui.config.v1";
    const original = await prisma.systemConfig.findUnique({ where: { key } });
    try {
      const saved = await saveUiConfigOverrides(
        { version: 1, branding: { unitName: "CSDL thử" }, pageTitles: { "/v5": "Trang thử" } },
        user
      );
      check("Lưu cấu hình vào SystemConfig", saved.overrides.branding?.unitName === "CSDL thử");
      const loaded = await loadResolvedUiConfig();
      check("Đọc lại cấu hình đã lưu", loaded.branding.unitName === "CSDL thử");
      check("Đọc lại tên trang đã lưu", loaded.pageTitles["/v5"] === "Trang thử");
      const overridesRead = await loadUiConfigOverrides();
      check("Đọc overrides thô", overridesRead.branding?.unitName === "CSDL thử");

      const reset = await resetUiConfig(user);
      check("Khôi phục mặc định", reset.branding.unitName === DEFAULT_UI_CONFIG.branding.unitName);
      check("Không còn bản ghi cấu hình", (await prisma.systemConfig.findUnique({ where: { key } })) === null);
    } finally {
      if (original) {
        await prisma.systemConfig.upsert({
          where: { key },
          create: original,
          update: { value: original.value, dataType: original.dataType, category: original.category },
        });
      } else {
        await prisma.systemConfig.deleteMany({ where: { key } });
      }
      await prisma.auditEvent.deleteMany({
        where: { resourceId: key, action: { in: ["UI_CONFIG_UPDATED", "UI_CONFIG_RESET"] } },
      });
    }
  }

  console.log("\n=== Gắn vào giao diện ===");
  const shell = read("src/components/v5/V5Shell.tsx");
  check("Shell dùng useUiConfig", shell.includes("useUiConfig()"));
  check("Shell tìm app trong config", shell.includes("findMiniappByPathIn(config.apps"));
  check("Shell dùng tên trang cấu hình", shell.includes("findPageTitle(config.pageTitles"));
  check("Branding lấy từ config", shell.includes("config.branding.unitName"));
  const store = read("src/app/store/page.tsx");
  check("Store dùng config.apps", store.includes("config.apps.filter"));
  check("Store dùng tên/mô tả cấu hình", store.includes("config.store.title"));
  const hook = read("src/hooks/useUiConfig.ts");
  check("Hook có cache và refresh", hook.includes("refreshUiConfig") && hook.includes("inflight"));
  const adminPage = read("src/app/admin/ui/page.tsx");
  check("Có trang cấu hình giao diện", adminPage.includes("Cấu hình tên & menu"));
  check("Có lưu/khôi phục", adminPage.includes("/api/admin/ui-config") && adminPage.includes("Khôi phục mặc định"));
  const api = read("src/app/api/admin/ui-config/route.ts");
  check("API kiểm tra quyền", api.includes("canManageUiConfig(user)"));
  check("API lưu qua server", api.includes("saveUiConfigOverrides"));

  console.log(`\nKẾT QUẢ: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
