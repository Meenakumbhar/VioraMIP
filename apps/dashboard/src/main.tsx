import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import "./styles.css";
import { queryClient, router } from "./router.tsx";

/** Dev-only gallery at /dev/gallery. The import.meta.env.DEV guard removes it from production bundles entirely. */
const Gallery = import.meta.env.DEV ? lazy(() => import("./dev/Gallery.tsx")) : null;
const showGallery = Gallery !== null && location.pathname.startsWith("/dev/gallery");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {showGallery && Gallery ? (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    ) : (
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )}
  </StrictMode>,
);
