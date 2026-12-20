import { securityHeaders } from "@athena/platform";
import { defineEventHandler, setResponseHeaders } from "h3";

export default defineEventHandler((event) => {
  setResponseHeaders(event, securityHeaders());
});
