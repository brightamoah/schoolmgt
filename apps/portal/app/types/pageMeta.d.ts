declare module "#app" {
  interface PageMeta {
    pageTitle?: string;
    pageDescription?: string;
    pageWidth?: "sm" | "md" | "lg" | "full";
  }
}

declare module "vue-router" {
  interface RouteMeta {
    pageTitle?: string;
    pageDescription?: string;
    pageWidth?: "sm" | "md" | "lg" | "full";
  }
}

export {};
