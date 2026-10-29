import fs from "node:fs";
import path from "node:path";
import { SCREEN_TOURS, findScreenTour } from "../src/config/screen-tours";

const root = process.cwd();
let pass = 0;
let fail = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${label}${ok || detail === undefined ? "" : ` — ${JSON.stringify(detail)}`}`);
  if (ok) pass++;
  else fail++;
}
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

console.log("=== Danh mục tour theo màn hình ===");
check("Có ít nhất 10 tour", SCREEN_TOURS.length >= 10, SCREEN_TOURS.length);
check("Mã tour không trùng", new Set(SCREEN_TOURS.map((tour) => tour.id)).size === SCREEN_TOURS.length);
check("Mọi tour có ít nhất 2 bước", SCREEN_TOURS.every((tour) => tour.steps.length >= 2));
check("Mọi bước có selector", SCREEN_TOURS.every((tour) => tour.steps.every((step) => step.selectors.length > 0)));
check("Mọi tour có đường dẫn", SCREEN_TOURS.every((tour) => tour.pathPrefixes.length > 0));

console.log("\n=== Nhận diện tour theo URL ===");
check("My Work", findScreenTour("/my-work").id === "my-work");
check("Giao ban", findScreenTour("/v5/giao-ban").id === "giao-ban");
check("Nhập liệu", findScreenTour("/v5/giao-ban/nhap").id === "entry");
check("Tổng quan", findScreenTour("/v5").id === "dashboard");
check("Báo cáo", findScreenTour("/reports").id === "reports");
check("Quản trị cấu hình", findScreenTour("/admin/config").id === "admin-config");
check("Kho mẫu", findScreenTour("/admin/report-templates").id === "report-templates");
check("Trang lạ dùng tour chung", findScreenTour("/khong-ton-tai").id === "generic");

console.log("\n=== Product Tour ===");
const tour = read("src/components/v5/ProductTour.tsx");
check("Dùng tour theo màn hình", tour.includes("findScreenTour(pathname)"));
check("Không tự điều hướng giữa các màn hình", !tour.includes("router.push"));
check("Lưu trạng thái theo màn hình", tour.includes("talung.screenTour.v1."));
check("Tự chạy lần đầu mỗi màn hình", tour.includes("readCompleted(storageKey)") && tour.includes("1400"));
check("Mở lại bằng ?tour=1", tour.includes('get("tour") === "1"'));
check("Có nút đóng / bỏ qua", tour.includes("Bỏ qua") && tour.includes("Đóng hướng dẫn"));
check("Có tiến độ bước", tour.includes("stepIndex + 1") && tour.includes("tour.steps.length"));
check("Bám theo cuộn/resize", tour.includes('window.addEventListener("scroll"') && tour.includes('window.addEventListener("resize"'));
check("Đóng bằng Escape", tour.includes('event.key === "Escape"'));

console.log("\n=== Điểm neo trong giao diện ===");
const pageHeader = read("src/components/v5/ui/page-header.tsx");
check("PageHeader có điểm neo", pageHeader.includes('data-tour="page-header"') && pageHeader.includes('data-tour="page-actions"'));
const shell = read("src/components/v5/V5Shell.tsx");
check("Main có điểm neo", shell.includes('data-tour="page-content"'));
check("Nút Hướng dẫn mở tour màn hình", shell.includes("startProductTour()"));
const store = read("src/app/store/page.tsx");
check("Store có điểm neo", store.includes('data-tour="store-hero"') && store.includes('data-tour="store-search"') && store.includes('data-tour="store-grid"'));
const dashboard = read("src/app/v5/page.tsx");
check("Dashboard có điểm neo KPI", dashboard.includes('data-tour="dashboard-kpi"'));
const myWork = read("src/app/my-work/page.tsx");
check("My Work có điểm neo KPI", myWork.includes('data-tour="my-work-kpi"'));
const reports = read("src/app/reports/page.tsx");
check("Báo cáo có điểm neo tab", reports.includes('data-tour="report-tabs"'));
const plans = read("src/app/plans/page.tsx");
check("Kế hoạch có điểm neo toolbar/nội dung", plans.includes('data-tour="plans-toolbar"') && plans.includes('data-tour="plans-content"'));
const configPage = read("src/app/admin/config/page.tsx");
check("Cấu hình có điểm neo", configPage.includes('data-tour="config-domains"') && configPage.includes('data-tour="config-editor"'));
const templatePage = read("src/app/admin/report-templates/page.tsx");
check("Kho mẫu có điểm neo", templatePage.includes('data-tour="template-upload"') && templatePage.includes('data-tour="template-list"'));
const help = read("src/app/huong-dan/page.tsx");
check("Hướng dẫn có danh sách tour", help.includes("SCREEN_TOURS.map") && help.includes("Tour theo màn hình"));

console.log(`\nKẾT QUẢ: ${pass} pass / ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
