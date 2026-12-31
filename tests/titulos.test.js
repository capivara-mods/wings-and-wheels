import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { RP } from "./helpers.js";
import { TITULOS } from "../Aviaobe/scripts/lib/titulos.js";

const lang = (f) => fs.readFileSync(path.join(RP, "texts", f), "utf8");

test("título da tela: código invisível (só formatação), um por veículo; o nome vem traduzido do idioma", () => {
  assert.equal(Object.keys(TITULOS).length, 12, "8 aviões + girocóptero + buggy + lancha + balão");
  assert.equal(new Set(Object.values(TITULOS)).size, 12);
  for (const [id, t] of Object.entries(TITULOS)) {
    assert.match(t, /^§r(§[0-9a-f])+$/, id);
    for (const l of ["pt_BR.lang", "en_US.lang"]) assert.match(lang(l), new RegExp(`^entity\\.${id}\\.name=.+$`, "m"), `${id} ${l}`);
  }
});
