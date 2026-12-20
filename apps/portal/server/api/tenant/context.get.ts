export default defineEventHandler(async (event) => {
  const tenant = await resolveTenant(event);

  return {
    data: {
      ...tenant,
      branding: {
        name: tenant.name,
      },
    },
  };
});
