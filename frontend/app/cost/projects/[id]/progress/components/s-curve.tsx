"use client";

import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import type { CostProgressOverview } from "@/hooks/use-cost-progress";

const ApexChart = dynamic(() => import("react-apexcharts"), { ssr: false });

const label = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "2-digit" });
const monthLabel = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", { month: "short", year: "2-digit" });

/** Kurva S: rencana (jadwal pekerjaan, atau kurva standar bila jadwal belum lengkap) dan progres aktual kumulatif dari tanggal laporan. */
export function SCurve({
  curve,
  planSource,
  period = "week",
}: {
  curve: CostProgressOverview["curve"];
  planSource: CostProgressOverview["summary"]["planSource"];
  /** Bulanan: label sumbu X berupa bulan (titik di akhir bulan). */
  period?: "week" | "month";
}) {
  const options: ApexOptions = {
    chart: { type: "line", height: 300, fontFamily: "inherit", toolbar: { show: false }, zoom: { enabled: false }, animations: { enabled: false } },
    colors: ["#98A2B3", "#1980C0"],
    stroke: { width: [2, 3], curve: "monotoneCubic", dashArray: [6, 0] },
    markers: { size: period === "month" ? 3 : 0, hover: { size: 4 } },
    dataLabels: { enabled: false },
    legend: { position: "top", horizontalAlign: "left", fontSize: "12px" },
    grid: { borderColor: "#EEF2F6", strokeDashArray: 4 },
    xaxis: {
      categories: curve.map((point, index) => (period === "month" && index > 0 ? monthLabel(point.date) : label(point.date))),
      tickAmount: Math.min(curve.length, period === "month" ? 12 : 8),
      labels: { rotate: 0, hideOverlappingLabels: true, style: { colors: "#64748B", fontSize: "10px" } },
      axisTicks: { show: false },
      tooltip: { enabled: false },
    },
    yaxis: { min: 0, max: 100, tickAmount: 5, labels: { formatter: (value) => `${Math.round(value)}%`, style: { colors: "#64748B", fontSize: "10px" } } },
    tooltip: { shared: true, y: { formatter: (value) => (value === null || value === undefined ? "-" : `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`) } },
  };
  const series = [
    { name: planSource === "SCHEDULE" ? "Rencana (Schedule Timeline)" : "Rencana (kurva S standar)", data: curve.map((point) => point.planned) },
    { name: "Aktual", data: curve.map((point) => point.actual) },
  ];
  return <ApexChart type="line" height={300} options={options} series={series} />;
}
