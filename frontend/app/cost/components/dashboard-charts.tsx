"use client";

import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import { formatRupiah } from "@/lib/helper";

const ApexChart = dynamic(() => import("react-apexcharts"), { ssr: false });

const PRIMARY = "#1980C0";
const AXIS = { colors: "#64748B", fontSize: "11px" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Angka sumbu ringkas: 1,5 M / 250 jt / 900 rb. */
export function compactRupiah(value: number) {
  const abs = Math.abs(value);
  const fmt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  if (abs >= 1e9) return `${fmt(value / 1e9)} M`;
  if (abs >= 1e6) return `${fmt(value / 1e6)} jt`;
  if (abs >= 1e3) return `${fmt(value / 1e3)} rb`;
  return fmt(value);
}

/** Tren realisasi biaya per bulan (satu seri): area tipis, crosshair + tooltip nominal penuh saat hover. */
export function TrendChart({ trend }: { trend: { month: number; amount: string }[] }) {
  const options: ApexOptions = {
    chart: { type: "area", fontFamily: "inherit", toolbar: { show: false }, zoom: { enabled: false } },
    colors: [PRIMARY],
    stroke: { width: 2, curve: "straight" },
    fill: { type: "gradient", gradient: { shadeIntensity: 1, opacityFrom: 0.25, opacityTo: 0.02, stops: [0, 100] } },
    markers: { size: 4, strokeWidth: 2, strokeColors: "#fff", hover: { size: 6 } },
    dataLabels: { enabled: false },
    grid: { borderColor: "#EEF2F6", strokeDashArray: 4 },
    xaxis: {
      categories: trend.map((point) => MONTHS[point.month - 1]),
      labels: { style: AXIS },
      axisBorder: { show: false },
      axisTicks: { show: false },
      crosshairs: { show: true, stroke: { color: "#CBD5E1", width: 1, dashArray: 3 } },
      tooltip: { enabled: false },
    },
    yaxis: { min: 0, forceNiceScale: true, labels: { formatter: (value) => compactRupiah(value), style: AXIS } },
    tooltip: { x: { show: true }, y: { title: { formatter: () => "Realisasi" }, formatter: (value) => formatRupiah(Number(value ?? 0)) } },
  };
  return <ApexChart type="area" height={280} options={options} series={[{ name: "Realisasi", data: trend.map((point) => Number(point.amount)) }]} />;
}

/** Jumlah proyek per status (satu seri, satu warna); nilai di atas batang dan tooltip saat hover. */
export function StatusChart({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  const options: ApexOptions = {
    chart: { type: "bar", fontFamily: "inherit", toolbar: { show: false } },
    colors: [PRIMARY],
    plotOptions: { bar: { columnWidth: "42%", borderRadius: 4, borderRadiusApplication: "end", dataLabels: { position: "top" } } },
    dataLabels: { enabled: true, offsetY: -20, style: { fontSize: "12px", fontWeight: 600, colors: ["#334155"] } },
    states: { hover: { filter: { type: "darken" } } },
    grid: { borderColor: "#EEF2F6", strokeDashArray: 4 },
    xaxis: { categories: rows.map((row) => row.label), labels: { style: AXIS }, axisBorder: { show: false }, axisTicks: { show: false } },
    yaxis: { min: 0, max: max + 1, tickAmount: Math.min(max + 1, 5), labels: { formatter: (value) => String(Math.round(value)), style: AXIS } },
    tooltip: { y: { title: { formatter: () => "Proyek" }, formatter: (value) => `${value} proyek` } },
  };
  return <ApexChart type="bar" height={280} options={options} series={[{ name: "Proyek", data: rows.map((row) => row.count) }]} />;
}
