#!/usr/bin/env node
// 좌석·명단 데이터 정합성 검사. 사용: node validate.mjs [repoRoot]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(process.argv[2] ?? process.cwd());
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const stripBom = s => s.replace(/^﻿/, "");

// const 전역은 컨텍스트 객체에 노출되지 않으므로 끝에 명시적으로 내보낸다
function load(file, names) {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${read(file)}\n;globalThis.__out = { ${names.join(", ")} };`, ctx, { filename: file });
  return ctx.__out;
}

function parseCsv(text) {
  const lines = stripBom(text).replace(/\r\n/g, "\n").split("\n").filter(l => l.trim());
  const header = lines.shift().split(",").map(s => s.trim());
  return lines.map((line, i) => {
    const cells = line.split(",");
    const row = { __line: i + 2 };
    header.forEach((h, j) => (row[h] = (cells[j] ?? "").trim()));
    return row;
  });
}

const errors = [], warns = [];
const { SEATS, MAP_WIDTH, MAP_HEIGHT } = load("js/data/seats.js", ["SEATS", "MAP_WIDTH", "MAP_HEIGHT"]);
const { DEFAULT_MEMBERS_CSV } = load("js/data/members.js", ["DEFAULT_MEMBERS_CSV"]);
const csvText = read("data/members.csv");

// 1) 좌석
const PREFIX = { G: "green", O: "orange", P: "pink", B: "blue" };
const byId = new Map();
for (const s of SEATS) {
  if (byId.has(s.id)) errors.push(`좌석ID 중복: ${s.id}`);
  byId.set(s.id, s);
  if (PREFIX[s.id[0]] !== s.zone) errors.push(`${s.id}: 접두사와 zone 불일치 (zone=${s.zone})`);
  if (!/^[GOPB]\d{2}$/.test(s.id)) warns.push(`${s.id}: ID 형식이 [GOPB]NN 아님`);
  if (s.x < 0 || s.y < 0 || s.w <= 0 || s.h <= 0 || s.x + s.w > MAP_WIDTH || s.y + s.h > MAP_HEIGHT)
    errors.push(`${s.id}: 좌표가 이미지(${MAP_WIDTH}×${MAP_HEIGHT}) 범위 밖 (x=${s.x}, y=${s.y}, w=${s.w}, h=${s.h})`);
}
for (let i = 0; i < SEATS.length; i++)
  for (let j = i + 1; j < SEATS.length; j++) {
    const a = SEATS[i], b = SEATS[j];
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ox > 0 && oy > 0) warns.push(`좌석 영역 겹침: ${a.id}(${a.name}) ↔ ${b.id}(${b.name}) ${ox}×${oy}px`);
  }

// 2) 명단
const rows = parseCsv(csvText);
const seen = new Map();
for (const r of rows) {
  const id = r["좌석ID"];
  if (!r["목원"]) { warns.push(`${r.__line}행: 목원 이름 없음 (앱에서 무시됨)`); continue; }
  if (!id) { warns.push(`${r.__line}행: 좌석ID 없음 → 목자 이름 매칭에 의존`); continue; }
  const seat = byId.get(id);
  if (!seat) { errors.push(`${r.__line}행: 존재하지 않는 좌석ID ${id}`); continue; }
  if (r["목자"] !== seat.name) errors.push(`${r.__line}행: ${id} 목자 "${r["목자"]}" ≠ 좌석 이름 "${seat.name}"`);
  const key = `${id}|${r["목원"]}`;
  if (seen.has(key)) warns.push(`${r.__line}행: ${id}에 목원 "${r["목원"]}" 중복 (${seen.get(key)}행)`);
  else seen.set(key, r.__line);
}

// 3) members.csv ↔ members.js 동기화
const norm = s => stripBom(s).replace(/\r\n/g, "\n").replace(/\n+$/, "");
if (norm(csvText) !== norm(DEFAULT_MEMBERS_CSV))
  errors.push("data/members.csv와 js/data/members.js(DEFAULT_MEMBERS_CSV) 내용이 다름 → sync-members 실행 필요");

// 요약
const zones = SEATS.reduce((m, s) => ((m[s.zone] = (m[s.zone] ?? 0) + 1), m), {});
const linked = new Set(rows.map(r => r["좌석ID"]).filter(id => byId.has(id)));
console.log(`좌석 ${SEATS.length}개 (${Object.entries(zones).map(([z, n]) => `${z} ${n}`).join(", ")})`);
console.log(`목원 ${rows.length}명 · 명단이 연결된 좌석 ${linked.size}/${SEATS.length}`);
const empty = SEATS.filter(s => !linked.has(s.id)).map(s => s.id);
if (empty.length) warns.push(`명단 없는 좌석: ${empty.join(", ")}`);
for (const w of warns) console.log(`⚠️  ${w}`);
for (const e of errors) console.log(`❌ ${e}`);
console.log(errors.length ? `\n오류 ${errors.length}건, 경고 ${warns.length}건` : `\n✅ 오류 없음 (경고 ${warns.length}건)`);
process.exit(errors.length ? 1 : 0);
