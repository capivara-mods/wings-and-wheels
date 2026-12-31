import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BP = path.join(ROOT, "Aviaobe");
export const RP = path.join(ROOT, "Aviaore");
export const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
// arquivo da entidade -> sufixo do id (o mangue é "plane")
export const PLANES = {
  "plane.json": "plane", "plane_oak.json": "plane_oak", "plane_spruce.json": "plane_spruce",
  "plane_birch.json": "plane_birch", "plane_cherry.json": "plane_cherry", "plane_dark_oak.json": "plane_dark_oak",
  "plane_jungle.json": "plane_jungle", "plane_acacia.json": "plane_acacia",
};
