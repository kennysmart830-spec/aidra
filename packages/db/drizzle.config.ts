import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: {
    // Set in the environment (Neon connection string). Never commit it.
    url: process.env.DATABASE_URL ?? "",
  },
});
