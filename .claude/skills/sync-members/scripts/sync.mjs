#!/usr/bin/env node
// data/members.csv → js/data/members.js(DEFAULT_MEMBERS_CSV) 재생성. 사용: node sync.mjs [repoRoot] [--check]
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const check = args.includes("--check");
const root = path.resolve(args.find(a => !a.startsWith("--")) ?? process.cwd());
const csvPath = path.join(root, "data/members.csv");
const jsPath = path.join(root, "js/data/members.js");

const HEADER = "// 기본 목데이터 (members.csv와 같은 내용). 실제 데이터는 화면의 '명단 불러오기'로 교체";
const prev = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, "utf8") : "";
const header = prev.split("\n")[0].startsWith("//") ? prev.split("\n")[0] : HEADER;

const csv = fs.readFileSync(csvPath, "utf8")
  .replace(/^﻿/, "")
  .replace(/\r\n/g, "\n")
  .replace(/\n*$/, "\n");
const body = csv.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
const next = `${header}\nconst DEFAULT_MEMBERS_CSV = \`${body}\`;\n`;

if (next === prev) { console.log("✅ members.js 이미 최신 (변경 없음)"); process.exit(0); }
if (check) { console.log("❌ members.js가 members.csv와 다름 (--check)"); process.exit(1); }
fs.writeFileSync(jsPath, next);
console.log(`✏️  members.js 갱신: 목원 ${csv.trim().split("\n").length - 1}명`);
