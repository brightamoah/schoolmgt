import type { DropdownMenuItem, FooterColumn, NavigationMenuItem } from "@nuxt/ui";
import { SIGN_OUT_LATER } from "~/lib/device/person";

export function usePortalNavigation() {
  const { t } = useI18n();
  const localePath = useLocalePath();
  const route = useRoute();
  const router = useRouter();
  const { loggedIn, user, session, clear } = useUserSession();
  const offline = useOffline();
  const confirm = useConfirm();

  const signingOut = ref<boolean>(false);

  const { can, canEverywhere } = usePermissions();
  const { uses } = useModules();
  const { learners: familyLearners } = useFamilyLearners();
  const isFamily = computed<boolean>(() => user.value?.role === "guardian" || user.value?.role === "learner");
  /** People who run the settings all schools share. */
  const isAdmin = computed<boolean>(() => canEverywhere("settings.manage"));

  function normalizePath(path: string): string {
    return path.replace(/\/+$/, "") || "/";
  }

  function isActive(path: string, exact = false): boolean {
    const current = normalizePath(route.path);
    const target = normalizePath(localePath(path));
    if (exact) return current === target;
    return current === target || current.startsWith(`${target}/`);
  }

  /** Whether an entry's page is on this device. */
  function opensNow(item: NavigationMenuItem): boolean {
    return Boolean(item.to) && canWorkOffline(user.value) && opensOffline(router.resolve(item.to!).name);
  }

  const publicLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        label: t("nav.home"),
        icon: "i-lucide-house",
        path: "/",
        exact: true,
      },
      {
        label: t("nav.programmes"),
        icon: "i-lucide-graduation-cap",
        path: "/programmes",
      },
      {
        label: t("nav.admissions"),
        icon: "i-lucide-clipboard-check",
        path: "/admissions",
      },
      {
        label: t("nav.about"),
        icon: "i-lucide-building-2",
        path: "/about",
      },
      {
        label: t("nav.help"),
        icon: "i-lucide-circle-help",
        path: "/help",
      },
    ].map(link => ({
      label: link.label,
      icon: link.icon,
      to: localePath(link.path),
      exact: link.exact,
      active: isActive(link.path, link.exact),
    })),
  );

  /** Settings tabs: personal first, then school setup in dependency order. */
  const settingsLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        key: "profile",
        icon: "i-lucide-user-round",
        path: "/settings",
        exact: true,
        show: true,
      },
      {
        key: "security",
        icon: "i-lucide-shield",
        path: "/settings/security",
        show: true,
      },
      {
        key: "preferences",
        icon: "i-lucide-sliders-horizontal",
        path: "/settings/preferences",
        show: true,
      },
      {
        key: "offline",
        icon: "i-lucide-cloud-off",
        path: "/settings/offline",
        show: canWorkOffline(user.value),
      },
      {
        key: "institution",
        icon: "i-lucide-building-2",
        path: "/settings/institution",
        show: isAdmin.value,
      },
      {
        key: "schools",
        icon: "i-lucide-school",
        path: "/settings/schools",
        show: can("settings.manage"),
      },
      {
        key: "modules",
        icon: "i-lucide-toggle-right",
        path: "/settings/modules",
        show: can("settings.manage"),
      },
      {
        key: "numbering",
        icon: "i-lucide-hash",
        path: "/settings/numbering",
        show: can("settings.manage"),
      },
      {
        key: "requests",
        icon: "i-lucide-clipboard-pen",
        path: "/settings/requests",
        show: can("requests.manage") && uses("requests"),
      },
      {
        key: "email",
        icon: "i-lucide-mail",
        path: "/settings/email",
        show: isAdmin.value,
      },
      {
        key: "attendance",
        icon: "i-lucide-clipboard-check",
        path: "/settings/attendance",
        show: can("attendance.manage") && uses("attendance"),
      },
      {
        key: "assessment",
        icon: "i-lucide-notebook-pen",
        path: "/settings/assessment",
        show: can("assessment.manage") && uses("assessment"),
      },
      {
        key: "reportCards",
        icon: "i-lucide-file-badge-2",
        path: "/settings/report-cards",
        show: can("assessment.manage") && uses("assessment"),
      },
      {
        key: "invoices",
        icon: "i-lucide-receipt-text",
        path: "/settings/invoices",
        show: can("finance.manage") && uses("fees"),
      },
    ]
      .filter(link => link.show)
      .map(link => ({
        label: t(`settings.tabs.${link.key}`),
        icon: link.icon,
        to: localePath(link.path),
        exact: link.exact,
      })),
  );

  /** Academics tabs: the calendar first, then the structure that hangs off it. */
  const academicsLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        key: "calendar",
        icon: "i-lucide-calendar-range",
        path: "/academics",
        exact: true,
      },
      { key: "levels", icon: "i-lucide-layers", path: "/academics/levels" },
      { key: "programmes", icon: "i-lucide-route", path: "/academics/programmes" },
      { key: "subjects", icon: "i-lucide-book-open", path: "/academics/subjects" },
      { key: "classes", icon: "i-lucide-users-round", path: "/academics/classes" },
      ...(can("academics.manage")
        ? [
            { key: "teachers", icon: "i-lucide-presentation", path: "/academics/teachers" },
          ]
        : []),
      ...(can("learners.view")
        ? [
            { key: "houses", icon: "i-lucide-house", path: "/academics/houses" },
          ]
        : []),
    ].map(link => ({
      label: t(`academics.tabs.${link.key}`),
      icon: link.icon,
      to: localePath(link.path),
      exact: link.exact,
    })),
  );

  /** Anyone who takes, follows or manages registers. */
  const canUseAttendance = computed<boolean>(() =>
    uses("attendance") && (can("attendance.take") || can("attendance.view") || can("attendance.manage")));

  /** Attendance tabs: the day's registers (and the register screen), then reports. */
  const attendanceLinks = computed<NavigationMenuItem[]>(() => [
    {
      label: t("attendance.tabs.registers"),
      icon: "i-lucide-clipboard-check",
      to: localePath("/attendance"),
      active: route.path === localePath("/attendance") || isActive("/attendance/register"),
    },
    {
      label: t("attendance.tabs.absences"),
      icon: "i-lucide-message-square-text",
      to: localePath("/attendance/absences"),
      active: isActive("/attendance/absences"),
    },
    {
      label: t("attendance.tabs.reports"),
      icon: "i-lucide-chart-column",
      to: localePath("/attendance/reports"),
      active: isActive("/attendance/reports"),
    },
  ]);

  /** Schedule tabs: what is on first, then the pages that set it up. */
  const scheduleLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        key: "week",
        icon: "i-lucide-calendar-days",
        path: "/schedule",
        exact: true,
      },
      { key: "activities", icon: "i-lucide-calendar-heart", path: "/schedule/activities" },
      ...(can("schedule.manage") && uses("timetable")
        ? [
            { key: "timetable", icon: "i-lucide-table-2", path: "/schedule/timetable" },
            { key: "day", icon: "i-lucide-clock", path: "/schedule/day" },
          ]
        : []),
    ].map(link => ({
      label: t(`schedule.tabs.${link.key}`),
      icon: link.icon,
      to: localePath(link.path),
      exact: link.exact,
    })),
  );

  /** Anyone who enters, follows or manages marks. */
  const canUseAssessment = computed<boolean>(() =>
    uses("assessment") && (can("assessment.enter") || can("assessment.view") || can("assessment.manage")));
  const assessmentLinks = useAssessmentLinks();

  /** Admissions tabs: the applications to work through, then the intakes they belong to. */
  const applicationsLinks = computed<NavigationMenuItem[]>(() => [
    {
      label: t("applications.tabs.applications"),
      icon: "i-lucide-inbox",
      to: localePath("/applications"),
      active: isActive("/applications") && !isActive("/applications/intakes"),
    },
    {
      label: t("applications.tabs.intakes"),
      icon: "i-lucide-door-open",
      to: localePath("/applications/intakes"),
      active: isActive("/applications/intakes"),
    },
  ]);

  /** Learners: the list, then the jobs that change many of them at once. */
  const learnersLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        key: "all",
        icon: "i-lucide-users",
        path: "/learners",
      },
      { key: "idCards", icon: "i-lucide-id-card", path: "/learners/id-cards" },
      ...(can("learners.manage")
        ? [
            { key: "import", icon: "i-lucide-file-spreadsheet", path: "/learners/import" },
            { key: "yearMove", icon: "i-lucide-arrow-up-right", path: "/learners/year-move" },
          ]
        : []),
    ].map(link => ({
      label: t(`learners.tabs.${link.key}`),
      icon: link.icon,
      to: localePath(link.path),
      active: link.key === "all"
        ? isActive("/learners")
        && !["id-cards", "import", "year-move"].some(page => isActive(`/learners/${page}`))
        : isActive(link.path),
    })));

  /** Fees tabs: what is owed first, then the records, then the fees they come from. */
  const feesLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        key: "overview",
        icon: "i-lucide-chart-pie",
        path: "/fees",
        exact: true,
      },
      { key: "structures", icon: "i-lucide-list-tree", path: "/fees/structures" },
      { key: "invoices", icon: "i-lucide-file-text", path: "/fees/invoices" },
      { key: "payments", icon: "i-lucide-banknote", path: "/fees/payments" },
    ].map(link => ({
      label: t(`fees.tabs.${link.key}`),
      icon: link.icon,
      to: localePath(link.path),
      exact: link.exact,
    })),
  );

  const peopleLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        key: "members",
        icon: "i-lucide-contact-round",
        path: "/people",
        exact: true,
      },
      { key: "invitations", icon: "i-lucide-send", path: "/people/invitations" },
      { key: "roles", icon: "i-lucide-key-round", path: "/people/roles" },
      {
        key: "devices",
        icon: "i-lucide-monitor-smartphone",
        path: "/people/devices",
        show: can("people.manage"),
      },
    ].filter(link => link.show !== false).map(link => ({
      label: t(`people.tabs.${link.key}`),
      icon: link.icon,
      to: localePath(link.path),
      exact: link.exact,
    })),
  );

  const accountLinks = computed<NavigationMenuItem[]>(() =>
    [
      {
        label: t("nav.dashboard"),
        icon: "i-lucide-layout-dashboard",
        path: "/dashboard",
      },
      {
        label: t("nav.settings"),
        icon: "i-lucide-settings",
        path: "/settings",
      },
    ].map(link => ({
      label: link.label,
      icon: link.icon,
      to: localePath(link.path),
      active: isActive(link.path),
    })),
  );

  /**
   * Dashboard sidebar in the order a school is set up and data flows through it:
   * Overview → Setup (academic structure, then the staff who teach it) → Learners (admitted and
   * enrolled into classes) → Teaching (the timetable, then registers and assessment, which need classes and learners)
   * → Finance (fees billed to enrolled learners) → Administration (settings).
   */
  const sidebarGroups = computed<{ key: string; label: string; items: NavigationMenuItem[] }[]>(() => {
    const setupGroup: NavigationMenuItem[] = [
      ...(can("settings.manage") || can("academics.manage")
        ? [
            {
              value: "setup",
              label: t("nav.setup"),
              icon: "i-lucide-file-spreadsheet",
              to: localePath("/setup"),
              active: isActive("/setup"),
            },
          ]
        : []),
      ...(can("academics.view")
        ? [
            {
              value: "academics",
              label: t("nav.academics"),
              icon: "i-lucide-graduation-cap",
              to: localePath("/academics"),
              active: isActive("/academics"),
              defaultOpen: true,
              children: academicsLinks.value,
            },
          ]
        : []),
      ...(can("people.view")
        ? [
            {
              value: "people",
              label: t("nav.people"),
              icon: "i-lucide-users",
              to: localePath("/people"),
              active: isActive("/people"),
              children: peopleLinks.value,
            },
          ]
        : []),
      ...(can("organisation.view") && uses("requests")
        ? [
            {
              value: "requests",
              label: t("nav.requests"),
              icon: "i-lucide-clipboard-pen",
              to: localePath("/requests"),
              active: isActive("/requests"),
            },
          ]
        : []),
      ...(can("organisation.view")
        ? [
            {
              value: "organisation",
              label: t("nav.organisation"),
              icon: "i-lucide-network",
              to: localePath("/organisation"),
              active: isActive("/organisation"),
            },
          ]
        : []),
    ];

    // Families apply first; an accepted application becomes a learner.
    const learnersGroup: NavigationMenuItem[] = [
      ...(can("admissions.view") && uses("admissions")
        ? [
            {
              value: "applications",
              label: t("nav.admissions"),
              icon: "i-lucide-inbox",
              to: localePath("/applications"),
              active: isActive("/applications"),
              children: applicationsLinks.value,
            },
          ]
        : []),
      ...(can("learners.view")
        ? [
            {
              value: "learners",
              label: t("nav.learners"),
              icon: "i-lucide-backpack",
              to: localePath("/learners"),
              active: isActive("/learners"),
              children: learnersLinks.value,
            },
          ]
        : []),
    ];

    const teachingGroup: NavigationMenuItem[] = [
      ...(can("academics.view") && uses("announcements")
        ? [
            {
              value: "announcements",
              label: t("nav.announcements"),
              icon: "i-lucide-megaphone",
              to: localePath("/announcements"),
              active: isActive("/announcements"),
            },
          ]
        : []),
      ...(can("academics.view")
        ? [
            {
              value: "schedule",
              label: t("nav.schedule"),
              icon: "i-lucide-calendar-days",
              to: localePath("/schedule"),
              active: isActive("/schedule"),
              children: scheduleLinks.value,
            },
          ]
        : []),
      ...(canUseAttendance.value
        ? [
            {
              value: "attendance",
              label: t("nav.attendance"),
              icon: "i-lucide-clipboard-check",
              to: localePath("/attendance"),
              active: isActive("/attendance"),
              defaultOpen: true,
              children: attendanceLinks.value,
            },
          ]
        : []),
      ...(canUseAssessment.value
        ? [
            {
              value: "assessment",
              label: t("nav.assessment"),
              icon: "i-lucide-notebook-pen",
              to: localePath("/assessment"),
              active: isActive("/assessment"),
              defaultOpen: true,
              children: assessmentLinks.value,
            },
          ]
        : []),
    ];

    const groups = [
      {
        key: "overview",
        label: t("nav.groups.overview"),
        items: [
          ...(isFamily.value
            ? []
            : [
                {
                  value: "dashboard",
                  label: t("nav.dashboard"),
                  icon: "i-lucide-layout-dashboard",
                  to: localePath("/dashboard"),
                  active: isActive("/dashboard"),
                },
              ]),
          // Staff whose own children attend the school see it too.
          ...(isFamily.value || familyLearners.value.length > 0
            ? [
                {
                  value: "family",
                  label: t("nav.family"),
                  icon: "i-lucide-users-round",
                  to: localePath("/family"),
                  active: isActive("/family"),
                },
              ]
            : []),
        ],
      },
      {
        key: "setup",
        label: t("nav.groups.setup"),
        items: setupGroup,
      },
      {
        key: "learners",
        label: t("nav.groups.learners"),
        items: learnersGroup,
      },
      {
        key: "teaching",
        label: t("nav.groups.teaching"),
        items: teachingGroup,
      },
      {
        key: "finance",
        label: t("nav.groups.finance"),
        items: can("finance.view") && uses("fees")
          ? [
              {
                value: "fees",
                label: t("nav.fees"),
                icon: "i-lucide-wallet",
                to: localePath("/fees"),
                active: isActive("/fees"),
                children: feesLinks.value,
              },
            ]
          : [],
      },
      {
        key: "administration",
        label: t("nav.groups.administration"),
        items: [
          {
            value: "settings",
            label: t("nav.settings"),
            icon: "i-lucide-settings",
            to: localePath("/settings"),
            active: isActive("/settings"),
            children: settingsLinks.value,
          },
          ...(canEverywhere("audit.view")
            ? [
                {
                  value: "audit",
                  label: t("nav.audit"),
                  icon: "i-lucide-scroll-text",
                  to: localePath("/audit"),
                  active: isActive("/audit"),
                },
              ]
            : []),
        ],
      },
    ];

    const shown = groups.filter(group => group.items.length > 0);
    return offline.online.value
      ? shown
      : offlineMenu(shown, opensNow, {
          works: t("offline.menu.works"),
          needsInternet: t("offline.menu.needsInternet"),
        });
  });

  const sidebarLinks = computed<NavigationMenuItem[][]>(() =>
    sidebarGroups.value.map(group => group.items));

  const sidebarGroupOpenValues = computed<string[][]>(() =>
    sidebarLinks.value.map(group =>
      group
        .filter(item => Boolean(item.children?.length) && item.defaultOpen !== false && typeof item.value === "string")
        .map(item => String(item.value)),
    ),
  );

  /** Sidebar footer links back to the public site. */
  const sidebarFooterLinks = computed<NavigationMenuItem[]>(() => [
    {
      label: t("nav.help"),
      icon: "i-lucide-life-buoy",
      to: localePath("/help"),
    },
    {
      label: t("nav.publicSite"),
      icon: "i-lucide-globe",
      to: localePath("/"),
    },
  ].map(link => (offline.online.value
    ? link
    : closedLink(link))));

  /** Privacy and terms: the footer's bottom bar. */
  const policyLinks = computed<NavigationMenuItem[]>(() => [
    {
      label: t("footer.privacy"),
      to: localePath("/privacy"),
    },
    {
      label: t("footer.terms"),
      to: localePath("/terms"),
    },
  ]);

  /** Policy links plus help: the slim auth-layout footer. */
  const legalLinks = computed<NavigationMenuItem[]>(() => [
    ...policyLinks.value,
    {
      label: t("nav.help"),
      to: localePath("/help"),
    },
  ]);

  /** Public footer directory, shaped for `UFooterColumns`. Policy links live in the bottom bar. */
  const footerColumns = computed<FooterColumn[]>(() => [
    {
      label: t("footer.columns.explore"),
      children: [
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
      ],
    },
    {
      label: t("footer.columns.support"),
      children: [
        {
          label: t("nav.help"),
          to: localePath("/help"),
        },
        {
          label: t("auth.login.forgot"),
          to: localePath("/auth/forgot-password"),
        },
        {
          label: t("footer.verifyEmail"),
          to: localePath("/auth/verify-email"),
        },
      ],
    },
    {
      label: t("footer.columns.account"),
      children: loggedIn.value
        ? [
            {
              label: t("nav.dashboard"),
              to: localePath("/dashboard"),
            },
            {
              label: t("nav.settings"),
              to: localePath("/settings"),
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
          ],
    },
  ]);

  async function signOut() {
    const unsent = offline.changes.value.length + offline.lockedChanges.value;
    if (unsent > 0) {
      const confirmed = await confirm({
        type: "warning",
        title: t("offline.signOut.title"),
        description: t(offline.hasPin.value
          ? "offline.signOut.description"
          : "offline.signOut.noPin", { count: unsent }, unsent),
        confirmLabel: t("common.signOut"),
      });
      if (!confirmed) return;
    }
    signingOut.value = true;

    try {
      if (!offline.online.value && !await offline.checkConnection()) {
        // The session is ended as soon as the server can be reached (`plugins/device.client.ts`).
        localStorage.setItem(SIGN_OUT_LATER, user.value?.id ?? "");
        await offline.leaveDevice();
        session.value = null;
        await navigateTo(localePath("/auth/offline"), { external: true, replace: true });
        return;
      }
      await $fetch("/api/auth/logout", { method: "POST" });
      await offline.leaveDevice();
      await clear();
      // A full page load, so nothing this person saw stays in memory for the next one.
      await navigateTo(localePath("/auth/login"), { external: true, replace: true });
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
        color: "error",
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
    settingsLinks,
    academicsLinks,
    learnersLinks,
    attendanceLinks,
    scheduleLinks,
    feesLinks,
    applicationsLinks,
    canUseAttendance,
    peopleLinks,
    sidebarGroups,
    sidebarLinks,
    sidebarGroupOpenValues,
    sidebarFooterLinks,
    policyLinks,
    legalLinks,
    footerColumns,
    accountItems,
    signOut,
  };
}
