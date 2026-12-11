import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",

  schema: "./database/players/schema.ts",

  out: "./database/players/migrations",
});