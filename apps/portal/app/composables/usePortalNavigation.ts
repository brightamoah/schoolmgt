import type { DropdownMenuItem, NavigationMenuItem } from "@nuxt/ui";

export interface FooterColumn {
  key: string;
  title: string;
  links: Array<{
    label: string;
    to: string;
  }>;
}

const ADMIN_ROLES = new Set<string>(["tenant_admin", "institution_admin"]);

export function usePortalNavigation() {
  const { t } = useI18n();
  const localePath = useLocalePath();
  const route = useRoute();
  const { loggedIn, user, clear } = useUserSession();

  const signingOut = ref<boolean>(false);

  const isAdmin = computed<boolean>(() => ADMIN_ROLES.has(user.value?.role ?? ""));

  function isActive(path: string): boolean {
    const target = localePath(path);
    return route.path === target || route.path.startsWith(`${target}/`);
  }

  const publicLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        label: t("nav.programmes"),
        path: "/programmes",
      },
      {
        label: t("nav.admissions"),
        path: "/admissions",
      },
      {
        label: t("nav.about"),
        path: "/about",
      },
      {
        label: t("nav.help"),
        path: "/help",
      },
    ].map(link => ({
      label: link.label,
      to: localePath(link.path),
      active: isActive(link.path),
    })),
  );

  const accountLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        label: t("nav.dashboard"),
        icon: "i-lucide-layout-dashboard",
        path: "/admin/dashboard",
        show: true,
      },
      {
        label: t("nav.changePassword"),
        icon: "i-lucide-key-round",
        path: "/account/password",
        show: true,
      },
      {
        label: t("nav.mailSettings"),
        icon: "i-lucide-mail",
        path: "/admin/settings/mail",
        show: isAdmin.value,
      },
    ]
      .filter(link => link.show)
      .map(link => ({
        label: link.label,
        icon: link.icon,
        to: localePath(link.path),
        active: isActive(link.path),
      })),
  );

  const legalLinks = computed<NavigationMenuItem[]>(() => [
    {
      label: t("footer.privacy"),
      to: localePath("/privacy"),
    },
    {
      label: t("footer.terms"),
      to: localePath("/terms"),
    },
    {
      label: t("nav.help"),
      to: localePath("/help"),
    },
  ]);

  const footerColumns = computed<FooterColumn[]>(() => [
    {
      key: "portal",
      title: t("footer.columns.portal"),
      links: [
        {
          label: t("nav.programmes"),
          to: localePath("/programmes"),
        },
        {
          label: t("nav.admissions"),
          to: localePath("/admissions"),
        },
        {
          label: t("nav.about"),
          to: localePath("/about"),
        },
        {
          label: t("nav.help"),
          to: localePath("/help"),
        },
      ],
    },
    {
      key: "account",
      title: t("footer.columns.account"),
      links: loggedIn.value
        ? [
            {
              label: t("nav.dashboard"),
              to: localePath("/admin/dashboard"),
            },
            {
              label: t("nav.changePassword"),
              to: localePath("/account/password"),
            },
          ]
        : [
            {
              label: t("common.signIn"),
              to: localePath("/auth/login"),
            },
            {
              label: t("nav.getStarted"),
              to: localePath("/auth/signup"),
            },
            {
              label: t("auth.login.forgot"),
              to: localePath("/auth/forgot-password"),
            },
          ],
    },
    {
      key: "legal",
      title: t("footer.columns.legal"),
      links: [
        {
          label: t("footer.privacy"),
          to: localePath("/privacy"),
        },
        {
          label: t("footer.terms"),
          to: localePath("/terms"),
        },
      ],
    },
  ]);

  async function signOut() {
    signingOut.value = true;

    try {
      await $fetch("/api/auth/logout", { method: "POST" });
      await clear();
      await navigateTo(localePath("/auth/login"));
    }
    finally {
      signingOut.value = false;
    }
  }

  const accountItems = computed<DropdownMenuItem[][]>(() => [
    accountLinks.value.map(link => ({
      label: link.label,
      icon: link.icon,
      to: link.to,
    })),
    [
      {
        label: t("common.signOut"),
        icon: "i-lucide-log-out",
        onSelect: () => {
          void signOut();
        },
      },
    ],
  ]);

  return {
    loggedIn,
    user,
    isAdmin,
    signingOut,
    publicLinks,
    accountLinks,
    legalLinks,
    footerColumns,
    accountItems,
    signOut,
  };
}
