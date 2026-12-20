import { bindings, defineConfig } from "cf/config";

// The production site: the static build in dist/, served as is. The subscribe form posts to Flock.
export default defineConfig({
	worker: {
		name: "me",
		compatibilityDate: "2026-04-10",
		workersDev: false,
		domains: ["parthkabra.me", "www.parthkabra.me"],
		previewUrls: true,
		observability: {
			enabled: true,
		},
		assets: {
			htmlHandling: "auto-trailing-slash",
			notFoundHandling: "404-page",
		},
		env: {
			ASSETS: bindings.assets(),
		},
	},
});
