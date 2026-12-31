import type { Permission } from "@athena/contracts";

declare module "#app" {
  interface PageMeta {
    pageTitle?: string;
    pageDescription?: string;
    pageWidth?: "sm" | "md" | "lg" | "xl" | "full";
    /** `false` when the page shows its own `h1`, such as a learner's name. */
    pageHeading?: boolean;
    /** True where only people of every school may come; false on an `admin` page that belongs to one school. */
    everySchool?: boolean;
    /** Required permission (or any one of a list), checked by the `permission` middleware. */
    permission?: Permission | readonly Permission[];
    /** A page of the owner console that only its owners may open. */
    consoleOwner?: boolean;
  }
}

declare module "vue-router" {
  interface RouteMeta {
    pageTitle?: string;
    pageDescription?: string;
    pageWidth?: "sm" | "md" | "lg" | "xl" | "full";
    /** `false` when the page shows its own `h1`, such as a learner's name. */
    pageHeading?: boolean;
    /** True where only people of every school may come; false on an `admin` page that belongs to one school. */
    everySchool?: boolean;
    /** Required permission (or any one of a list), checked by the `permission` middleware. */
    permission?: Permission | readonly Permission[];
    /** A page of the owner console that only its owners may open. */
    consoleOwner?: boolean;
  }
}

export {};
