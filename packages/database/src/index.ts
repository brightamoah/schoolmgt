export {
  acrossSchools,
  createDatabase,
  forSchools,
  readSchoolScope,
  resolveDatabase,
  setConsoleContext,
  setSchoolScope,
  setUserContext,
  withConsole,
  withMailWorker,
  withTenant,
} from "./client";
export type {
  CreateDatabaseOptions,
  Database,
  DatabaseTransaction,
  DbClient,
  ResolveDatabaseOptions,
} from "./client";
export { relations } from "./relations";
export * from "./schema";
