import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return { name: "SEAAS — Smart Examination Access and Assessment System", short_name: "SEAAS", description: "Examination access and assessment infrastructure.", start_url: "/", display: "standalone", background_color: "#18181b", theme_color: "#18181b" };
}
