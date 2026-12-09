"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function WeeklyChart({ data }: { data: { dia: string; horas: number; extras: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} barGap={2}>
        <CartesianGrid vertical={false} stroke="#e2e8f0" />
        <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis tickLine={false} axisLine={false} fontSize={12} width={32} />
        <Tooltip formatter={(v: number) => `${v.toFixed(1)} h`} />
        <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="horas" name="Horas" fill="#13b5a6" />
        <Bar dataKey="extras" name="Extras" fill="#F59E0B" />
      </BarChart>
    </ResponsiveContainer>
  );
}
