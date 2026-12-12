import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  override: false,
});

if (
  !process.env.CLERK_PUBLISHABLE_KEY &&
  !process.env.VITE_CLERK_PUBLISHABLE_KEY
) {
  dotenv.config({
    path: fileURLToPath(new URL("../../frontend/.env", import.meta.url)),
    override: false,
  });
}
