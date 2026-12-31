import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BP, RP } from "./helpers.js";

const chaves = (p) => Object.fromEntries(fs.readFileSync(p, "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#"))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

test("inglês e português com as mesmas chaves, nos dois packs", () => {
  for (const pack of [BP, RP]) {
    const pt = chaves(path.join(pack, "texts/pt_BR.lang")), en = chaves(path.join(pack, "texts/en_US.lang"));
    assert.deepEqual(Object.keys(en).sort(), Object.keys(pt).sort(), pack);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pack, "texts/languages.json"), "utf8")).sort(), ["en_US", "pt_BR"]);
  }
});

test("o inglês não ficou com texto em português (acentos de pt-BR)", () => {
  const en = chaves(path.join(RP, "texts/en_US.lang"));
  for (const [k, v] of Object.entries(en)) assert.ok(!/[ãõçáéíóúâêô]/i.test(v), `${k}=${v}`);
});
