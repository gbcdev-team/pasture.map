#!/usr/bin/env node
// index.html의 ?v=N 캐시 버스팅 쿼리를 일괄 갱신. 사용: node bump.mjs [htmlPath] [N]
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const file = path.resolve(args.find(a => !/^\d+$/.test(a)) ?? "index.html");
const forced = args.find(a => /^\d+$/.test(a));

const html = fs.readFileSync(file, "utf8");
const found = [...html.matchAll(/([\w./-]+)\?v=(\d+)/g)];
if (!found.length) { console.log("?v=N 참조가 없습니다."); process.exit(1); }

const max = Math.max(...found.map(m => Number(m[2])));
const next = forced ? Number(forced) : max + 1;
const out = html.replace(/([\w./-]+)\?v=(\d+)/g, (_, p) => `${p}?v=${next}`);
fs.writeFileSync(file, out);
for (const m of found) console.log(`${m[1]}: v=${m[2]} → v=${next}`);
console.log(`\n${found.length}개 참조 갱신 (${path.relative(process.cwd(), file) || file})`);
