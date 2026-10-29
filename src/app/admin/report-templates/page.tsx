"use client";

import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, Star, Trash2, Upload } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { Badge } from "@/components/v5/ui/badge";
import { Button } from "@/components/v5/ui/button";
import { Card } from "@/components/v5/ui/card";
import { PageHeader } from "@/components/v5/ui/page-header";
import type { ReportTemplateEntry } from "@/config/business-config";

const REPORT_TYPES = [
  { value: "BRIEFING", label: "Báo cáo giao ban" },
  { value: "MONTHLY", label: "Báo cáo tháng" },
  { value: "EVALUATION", label: "Đánh giá" },
  { value: "OTHER", label: "Khác" },
];

export default function ReportTemplatesPage() {
  const [templates, setTemplates] = useState<ReportTemplateEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState("");
  const [reportType, setReportType] = useState("BRIEFING");
  const [version, setVersion] = useState("1");
  const [file, setFile] = useState<File | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/report-templates", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không tải được kho mẫu");
      setTemplates(json.templates || []);
    } catch (error: any) {
      toast.error(error.message || "Không tải được kho mẫu");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const upload = async () => {
    if (!file) {
      toast.error("Vui lòng chọn file mẫu");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("name", name || file.name.replace(/\.[^.]+$/, ""));
      form.set("reportType", reportType);
      form.set("version", version);
      const res = await fetch("/api/admin/report-templates", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không tải mẫu lên được");
      toast.success("Đã thêm mẫu báo cáo");
      setFile(null);
      setName("");
      setVersion("1");
      await load();
    } catch (error: any) {
      toast.error(error.message || "Không tải mẫu lên được");
    } finally {
      setUploading(false);
    }
  };

  const action = async (id: string, actionName: "activate" | "delete") => {
    if (actionName === "delete" && !window.confirm("Xóa mẫu báo cáo này?")) return;
    try {
      const res = await fetch("/api/admin/report-templates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: actionName, id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Không cập nhật được mẫu");
      toast.success(actionName === "activate" ? "Đã chọn mẫu đang áp dụng" : "Đã xóa mẫu");
      await load();
    } catch (error: any) {
      toast.error(error.message || "Không cập nhật được mẫu");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-24">
      <PageHeader
        eyebrow="Kho mẫu báo cáo"
        title="Mẫu Word / Excel"
        badges={<Badge variant="outline">{templates.length} mẫu</Badge>}
        description="Lưu trữ và chọn mẫu đang áp dụng. File mẫu được giữ trong kho riêng, tải qua route có kiểm tra đăng nhập."
      />

      <Card data-tour="template-upload" className="space-y-3 p-4">
        <div className="text-sm font-semibold text-v5-ink">Thêm mẫu mới</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
              Tên mẫu
            </label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="VD: Báo cáo giao ban tuần"
              className="h-9 w-full rounded-md border border-v5-line bg-v5-surface px-2.5 text-[12px] text-v5-ink outline-none focus:border-v5-accent"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
              Loại báo cáo
            </label>
            <select
              value={reportType}
              onChange={(event) => setReportType(event.target.value)}
              className="h-9 w-full rounded-md border border-v5-line bg-v5-surface px-2.5 text-[12px] text-v5-ink outline-none focus:border-v5-accent"
            >
              {REPORT_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
              Phiên bản
            </label>
            <input
              type="number"
              min={1}
              max={999}
              value={version}
              onChange={(event) => setVersion(event.target.value)}
              className="h-9 w-full rounded-md border border-v5-line bg-v5-surface px-2.5 text-[12px] text-v5-ink outline-none focus:border-v5-accent"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-v5-muted">
              File .docx / .xlsx
            </label>
            <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-v5-line bg-v5-surface px-2.5 text-[11px] font-semibold text-v5-ink hover:bg-v5-bg">
              <Upload className="h-3.5 w-3.5" />
              <span className="truncate">{file?.name || "Chọn file"}</span>
              <input
                type="file"
                accept=".docx,.xlsx"
                className="hidden"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>
          </div>
        </div>
        <Button size="sm" onClick={upload} disabled={uploading}>
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          Tải mẫu lên
        </Button>
      </Card>

      <Card data-tour="template-list" className="overflow-hidden p-0">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-8 text-sm text-v5-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Đang tải kho mẫu…
          </div>
        ) : templates.length === 0 ? (
          <div className="p-8 text-center text-sm text-v5-muted">Chưa có mẫu báo cáo nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-v5-bg text-[10px] uppercase tracking-wide text-v5-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Mẫu</th>
                  <th className="px-3 py-2 font-semibold">Loại</th>
                  <th className="px-3 py-2 font-semibold">Phiên bản</th>
                  <th className="px-3 py-2 font-semibold">Trạng thái</th>
                  <th className="px-3 py-2 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-v5-line">
                {templates.map((item) => (
                  <tr key={item.id} className="hover:bg-v5-bg/60">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {item.fileType === "XLSX" ? (
                          <FileSpreadsheet className="h-4 w-4 text-v5-success" />
                        ) : (
                          <FileText className="h-4 w-4 text-v5-accent" />
                        )}
                        <div>
                          <div className="font-semibold text-v5-ink">{item.name}</div>
                          <div className="text-[10px] text-v5-muted">{item.fileName}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-v5-muted">
                      {REPORT_TYPES.find((type) => type.value === item.reportType)?.label || item.reportType}
                    </td>
                    <td className="px-3 py-2 text-v5-muted">v{item.version}</td>
                    <td className="px-3 py-2">
                      {item.active ? <Badge variant="success">Đang áp dụng</Badge> : <Badge variant="outline">Lưu trữ</Badge>}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <a
                          href={`/api/report-templates/${item.id}/file`}
                          className="rounded p-1 text-v5-muted hover:bg-v5-bg hover:text-v5-accent"
                          title="Tải mẫu"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        {!item.active && (
                          <button
                            type="button"
                            onClick={() => void action(item.id, "activate")}
                            className="rounded p-1 text-v5-muted hover:bg-v5-bg hover:text-v5-gold-ink"
                            title="Chọn áp dụng"
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void action(item.id, "delete")}
                          className="rounded p-1 text-v5-muted hover:bg-status-danger-bg hover:text-status-danger"
                          title="Xóa"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
