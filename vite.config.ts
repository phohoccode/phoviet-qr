import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { imagesOptimizer } from "@vinext/cloudflare/images/images-optimizer";

// Signal next.config.ts to omit Docker-only `output: "standalone"` during Cloudflare Workers builds.
process.env.VINEXT_CLOUDFLARE_BUILD = "1";

/**
 * Swaps the Node/sharp image processor for the Cloudflare Images binding
 * processor in Cloudflare Workers builds so native libvips/sharp is never
 * bundled into workerd.
 */
const cloudflareImageProcessorPlugin: Plugin = {
  name: "phoviet-cloudflare-image-processor",
  enforce: "pre",
  resolveId(source, importer) {
    if (!importer) return null;
    const normalizedImporter = importer.replaceAll("\\", "/");
    if (
      (source === "./processor" &&
        normalizedImporter.endsWith("/src/server/images/upload.ts")) ||
      source === "@/server/images/processor"
    ) {
      return path.resolve(
        import.meta.dirname,
        "src/server/images/processor.cloudflare.ts",
      );
    }
    return null;
  },
};

export default defineConfig({
  plugins: [
    cloudflareImageProcessorPlugin,
    vinext({
      images: { optimizer: imagesOptimizer() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
