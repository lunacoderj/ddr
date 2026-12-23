import { Images } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { getPublicGallery } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Gallery",
  description: "Approved campus photography and media from DDR Group of Institutions.",
};

export default function GalleryPage() {
  const items = getPublicGallery();
  return (
    <div>
      <PageHeader
        title="Campus Gallery"
        description="Approved photographs and media showcasing campus life and academic activities."
      />
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
        {items.length === 0 ? (
          <EmptyState
            icon={<Images className="h-5 w-5" aria-hidden="true" />}
            title="No gallery media published yet"
            description="Only owner-supplied, consented institutional photographs will be uploaded here via Cloudflare R2 storage in later phases."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <figure
                key={item.id}
                className="overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest"
              >
                <div className="aspect-[16/10] w-full bg-surface-container">
                  <img
                    src={item.imageUrl}
                    alt={item.altText}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="p-4 text-sm font-medium text-on-surface">
                  {item.title}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
