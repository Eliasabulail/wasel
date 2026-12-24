import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wasel واصل — Delivery Tracking", short_name: "Wasel واصل",
    description: "Last-mile delivery tracking for Palestine: dispatch, drivers, COD cash and recipient tracking. English + Arabic.",
    id: "/", start_url: "/", scope: "/", display: "standalone", orientation: "portrait",
    lang: "en", dir: "ltr", categories: ["business", "productivity"],
    background_color: "#f4f3fa", theme_color: "#141433",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
