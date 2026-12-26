import type { Directive } from "vue";

export type RevealDirection = "up" | "down" | "left" | "right" | "scale";

export interface RevealOptions {
  delay?: number;
  direction?: RevealDirection;
}

export type RevealBinding = number | RevealOptions | undefined;

declare module "vue" {
  interface GlobalDirectives {
    vReveal: Directive<HTMLElement, RevealBinding>;
  }
}

export {};
