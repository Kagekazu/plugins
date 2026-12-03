import { ManifestBuilder } from "./ManifestBuilder";

(async () => {
  const builder = new ManifestBuilder("../plugins.json", "../manifest.json");
  await builder.build();
})().catch((err) => {
  console.error(err);
  console.error("Manifest generation failed; manifest.json was not changed.");
  process.exit(1);
});
