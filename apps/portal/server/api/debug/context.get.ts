export default defineEventHandler(async (event) => {
  if (!import.meta.dev) {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }

  const host = getRequestHeader(event, "host") ?? "";

  try {
    const tenant = await resolveTenant(event);
    return { host, tenant };
  }
  catch (error) {
    return {
      host,
      error: error instanceof Error
        ? error.message
        : String(error),
    };
  }
});
