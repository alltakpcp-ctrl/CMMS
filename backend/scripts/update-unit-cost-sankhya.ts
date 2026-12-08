// Atualiza Part.unitCost a partir do CSV de custos do Sankhya
// (precos_pecas_manutencao_sankhya_*.csv: CODPROD;...;CUSTO_UNIT_SEM_ICMS;DATA_CUSTO).
// Casa Part.code com CODPROD. Sem --apply só lê e mostra o que mudaria.
// Uso: npx tsx scripts/update-unit-cost-sankhya.ts <arquivo.csv> [--env=.env.prod] [--apply]
import dotenv from "dotenv";
const envArg = process.argv.find((a) => a.startsWith("--env="));
dotenv.config(envArg ? { path: envArg.slice(6), override: true } : undefined);

import fs from "fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const file = process.argv.slice(2).find((a) => !a.startsWith("--"));

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ";") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

function readCsv(p: string): Map<string, { cost: number; date: string; desc: string }> {
  const text = fs.readFileSync(p, "utf8").replace(/^﻿/, "");
  // quebra em registros respeitando aspas (há descrição com quebra de linha dentro)
  const lines: string[] = [];
  let cur = "";
  let q = false;
  for (const ch of text) {
    if (ch === '"') q = !q;
    if (!q && (ch === "\n" || ch === "\r")) { if (cur) lines.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur) lines.push(cur);
  const header = lines[0].split(";");
  const iCod = header.indexOf("CODPROD");
  const iDesc = header.indexOf("DESCRPROD");
  const iCost = header.indexOf("CUSTO_UNIT_SEM_ICMS");
  const iDate = header.indexOf("DATA_CUSTO");
  if (iCod < 0 || iCost < 0) throw new Error("Cabeçalho inesperado: " + header.join(";"));
  const map = new Map<string, { cost: number; date: string; desc: string }>();
  for (const line of lines.slice(1)) {
    // descrições com ";" vêm entre aspas
    const cols = splitCsvLine(line);
    const cost = Number(cols[iCost].replace(",", "."));
    if (!Number.isFinite(cost) || cost <= 0) continue;
    map.set(cols[iCod].trim(), { cost: Math.round(cost * 100) / 100, date: cols[iDate], desc: cols[iDesc] });
  }
  return map;
}

async function main() {
  if (!file) throw new Error("Informe o caminho do CSV.");
  const host = (process.env.DATABASE_URL ?? "").match(/@([^/:]+)/)?.[1] ?? "?";
  console.log(`Banco: ${host} | modo: ${APPLY ? "APPLY (grava)" : "dry-run (só leitura)"}`);

  const costs = readCsv(file);
  const parts = await prisma.part.findMany({ select: { id: true, code: true, description: true, unitCost: true } });

  const toUpdate: { id: string; code: string; desc: string; from: number | null; to: number }[] = [];
  let same = 0;
  const notFound: string[] = [];
  for (const p of parts) {
    const c = costs.get(p.code.trim());
    if (!c) { notFound.push(p.code); continue; }
    const from = p.unitCost == null ? null : Number(p.unitCost);
    if (from !== null && Math.abs(from - c.cost) < 0.005) { same++; continue; }
    toUpdate.push({ id: p.id, code: p.code, desc: p.description, from, to: c.cost });
  }

  console.log(`Peças no CMMS: ${parts.length} | no CSV: ${costs.size}`);
  console.log(`Com custo no Sankhya: ${parts.length - notFound.length} (mudaria: ${toUpdate.length}, já igual: ${same})`);
  console.log(`Sem custo no Sankhya (ficam como estão): ${notFound.length}`);
  console.log(`Já tinham unitCost e mudariam: ${toUpdate.filter((u) => u.from !== null).length}`);
  for (const u of toUpdate.slice(0, 15)) console.log(`  ${u.code} ${u.desc.slice(0, 40)}: ${u.from ?? "—"} → ${u.to}`);

  if (!APPLY) return;
  let done = 0;
  for (let i = 0; i < toUpdate.length; i += 200) {
    const batch = toUpdate.slice(i, i + 200);
    await prisma.$transaction(batch.map((u) => prisma.part.update({ where: { id: u.id }, data: { unitCost: u.to } })));
    done += batch.length;
  }
  console.log(`Atualizadas: ${done}`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
