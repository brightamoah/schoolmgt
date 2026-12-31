export default defineAppConfig({
  ui: {
    colors: {
      primary: "brand",
      neutral: "zinc",
    },
    button: {
      slots: {
        base: "transition-[color,background-color,box-shadow] duration-150 font-medium",
      },
      compoundVariants: [
        { color: "primary", variant: "solid", class: "shadow-button" },
        { color: "neutral", variant: "solid", class: "shadow-button" },
        { color: "neutral", variant: "outline", class: "shadow-xs bg-default" },
      ],
    },
    input: {
      slots: {
        base: "transition-shadow duration-150 shadow-xs",
      },
    },
    select: {
      slots: {
        base: "shadow-xs",
      },
    },
    selectMenu: {
      slots: {
        base: "shadow-xs",
      },
    },
    // Headings step down from the page title: section (xl), card (lg), group in a form (base).
    pageCard: {
      // A section heading leaves its buttons the room they need, instead of half the page.
      compoundVariants: [
        {
          variant: "naked",
          orientation: "horizontal",
          class: { container: "lg:grid-cols-[minmax(0,1fr)_auto]" },
        },
      ],
      variants: {
        variant: {
          naked: {
            title: "text-xl tracking-tight",
            description: "text-sm text-muted max-w-2xl",
          },
          subtle: {
            root: "bg-default ring ring-default shadow-surface rounded-xl dark:bg-elevated/50 dark:shadow-none",
          },
        },
      },
    },
    navigationMenu: {
      slots: {
        link: "transition-colors",
      },
    },
    modal: {
      slots: {
        title: "text-lg tracking-tight",
      },
    },
    slideover: {
      slots: {
        title: "text-lg tracking-tight",
      },
      variants: {
        side: {
          right: {
            content: "sm:max-w-2xl",
          },
          left: {
            content: "sm:max-w-2xl",
          },
        },
      },
    },
  },
});
