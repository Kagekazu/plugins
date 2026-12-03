import { GitHubClient } from "./GitHubClient";
import { CombinedPluginManifest } from "../../shared-types/src/PluginTypes";

const CURRENT_API_VERSION = 15;

export interface SourcePlugin {
  repo: string;
  manifest: string;
}
export class PluginEntry {
  constructor(
    private source: SourcePlugin,
    private existing: CombinedPluginManifest | undefined
  ) {}

  // Throws on any failure: returning nothing here would drop the plugin from
  // manifest.json, and the release script would then push that broken manifest.
  public async enrich(): Promise<CombinedPluginManifest> {
    try {
      const manifestRes = await fetch(this.source.manifest);
      if (!manifestRes.ok) {
        throw new Error(
          `Failed to fetch manifest: ${this.source.manifest} (HTTP ${manifestRes.status})`
        );
      }

      const manifest = (await manifestRes.json()) as CombinedPluginManifest;
      const client = new GitHubClient(this.source.repo);

      const { version, totalDownloads } =
        await client.getLatestVersionAndTotalDownloads();
      const downloadLink = `${this.source.repo}/releases/latest/download/latest.zip`;

      const versionChanged =
        !this.existing || this.existing.AssemblyVersion !== version;

      const enriched: CombinedPluginManifest = {} as CombinedPluginManifest;
      enriched.Author = manifest.Author || "Unknown";
      enriched.Name =
        manifest.Name || this.source.repo.split("/").pop() || "Unknown Plugin";
      enriched.InternalName =
        manifest.InternalName || enriched.Name.replaceAll(" ", "");
      enriched.Punchline = manifest.Punchline || "";
      enriched.Description = manifest.Description || "";
      enriched.IconUrl = manifest.IconUrl || "";
      enriched.ApplicableVersion = manifest.ApplicableVersion || "any";
      enriched.RepoUrl = this.source.repo;
      enriched.Tags = manifest.Tags || [];
      enriched.DalamudApiLevel =
        manifest.DalamudApiLevel || CURRENT_API_VERSION;
      enriched.AssemblyVersion = version;
      enriched.DownloadLinkInstall = downloadLink;
      enriched.DownloadLinkUpdate = downloadLink;

      const preRelease = await client.getLatestPreReleaseDownload();
      if (preRelease) {
        const versionMatch = preRelease.tag.match(/^v?(\d+(?:\.\d+){1,3})/);
        const apiMatch = preRelease.tag.match(/api(\d+)/i);

        // Prefer apiN from tag, else the plugin manifest's API (not a stale hardcoded default).
        enriched.TestingDalamudApiLevel = apiMatch
          ? Number(apiMatch[1])
          : (manifest.DalamudApiLevel || CURRENT_API_VERSION);
        enriched.TestingAssemblyVersion = versionMatch ? versionMatch[1] : "";
        enriched.DownloadLinkTesting = preRelease.downloadUrl;
      }

      enriched.DownloadCount = versionChanged
        ? totalDownloads
        : this.existing?.DownloadCount ?? totalDownloads;
      enriched.LastUpdated = versionChanged
        ? Date.now()
        : this.existing?.LastUpdated ?? Date.now();

      if (preRelease) {
        enriched.TestingLastUpdated = preRelease.publishedAt;
      }

      return enriched;
    } catch (err) {
      throw new Error(`Error enriching plugin: ${this.source.repo}`, {
        cause: err,
      });
    }
  }
}
