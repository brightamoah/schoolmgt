/** Shows the error page when this address has no school, or its school could not be looked up. */
export default defineNuxtPlugin({
  name: "address-error",
  enforce: "pre",
  setup() {
    const error = useRequestEvent()?.context.addressError;
    if (error) showError({ ...error, fatal: true });
  },
});
