import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [svelte()],
    resolve: {
        alias: {
            $ui: fileURLToPath(new URL("./src/lib/ui", import.meta.url)),
            // Shared with the bot, so the two cannot drift.
            $config: fileURLToPath(
                new URL("./tgcloud/lib/config.js", import.meta.url),
            ),
            $status: fileURLToPath(
                new URL("./tgcloud/lib/health.js", import.meta.url),
            ),
            $notice: fileURLToPath(
                new URL("./tgcloud/lib/notice.js", import.meta.url),
            ),
            $stats: fileURLToPath(
                new URL("./tgcloud/lib/stats.js", import.meta.url),
            ),
            $about: fileURLToPath(
                new URL("./tgcloud/lib/about.js", import.meta.url),
            ),
            $filters: fileURLToPath(
                new URL("./tgcloud/lib/forwarding/filters.js", import.meta.url),
            ),
            $transforms: fileURLToPath(
                new URL(
                    "./tgcloud/lib/forwarding/transforms.js",
                    import.meta.url,
                ),
            ),
        },
    },
    build: { outDir: "dist", emptyOutDir: true },
});
