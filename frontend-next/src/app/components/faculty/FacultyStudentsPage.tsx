"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { facultyApiService } from "@/app/services/faculty/faculty-api.service";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { AI_SIMULATION_ENABLED } from "@/app/config/features";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

export function FacultyStudentsPage() {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  /** Only the answer for the latest search may be shown. */
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = latest.current;
    const students = await facultyApiService.listStudents(search || undefined);
    if (request === latest.current) setRows(students);
  }, [search]);

  useEffect(() => {
    latest.current++;
    const t = setTimeout(() => void load(), 300);
    return () => clearTimeout(t);
  }, [load]);

  useAutoRefresh(load, { every: 60_000 });

  return (
    <div className="space-y-4">
      <Input
        placeholder="Search students…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-md"
      />
      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              {AI_SIMULATION_ENABLED && <TableHead>Cases</TableHead>}
              {AI_SIMULATION_ENABLED && <TableHead>Avg score</TableHead>}
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium">
                  {s.firstName} {s.lastName}
                </TableCell>
                <TableCell>{s.email}</TableCell>
                {AI_SIMULATION_ENABLED && (
                  <TableCell>{s.medprepCasesCompleted ?? 0}</TableCell>
                )}
                {AI_SIMULATION_ENABLED && (
                  <TableCell>
                    {s.avgMedprepScore != null
                      ? Math.round(s.avgMedprepScore)
                      : "—"}
                  </TableCell>
                )}
                <TableCell>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/faculty/students/${s.id}`}>View</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
