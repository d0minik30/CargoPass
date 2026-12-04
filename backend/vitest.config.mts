// Vitest configuration: run every *.test.ts file in tests/ in a Node environment.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // argon2 password hashing is deliberately slow, so give tests some room.
    testTimeout: 20000,
  },
});
