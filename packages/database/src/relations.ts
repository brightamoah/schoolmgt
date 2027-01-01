import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";

export const relations = defineRelations(schema, r => ({
  tenants: {
    domains: r.many.tenantDomains({
      from: r.tenants.id,
      to: r.tenantDomains.tenantId,
    }),
    memberships: r.many.memberships({
      from: r.tenants.id,
      to: r.memberships.tenantId,
    }),
    sessions: r.many.sessions({
      from: r.tenants.id,
      to: r.sessions.tenantId,
    }),
    authTokens: r.many.authTokens({
      from: r.tenants.id,
      to: r.authTokens.tenantId,
    }),
    mailSettings: r.one.mailSettings({
      from: r.tenants.id,
      to: r.mailSettings.tenantId,
    }),
    institutions: r.many.institutions({
      from: r.tenants.id,
      to: r.institutions.tenantId,
    }),
    invitations: r.many.invitations({
      from: r.tenants.id,
      to: r.invitations.tenantId,
    }),
  },
  institutions: {
    tenant: r.one.tenants({
      from: r.institutions.tenantId,
      to: r.tenants.id,
    }),
    campuses: r.many.campuses({
      from: r.institutions.id,
      to: r.campuses.institutionId,
    }),
  },
  campuses: {
    institution: r.one.institutions({
      from: r.campuses.institutionId,
      to: r.institutions.id,
    }),
  },
  invitations: {
    invitedBy: r.one.users({
      from: r.invitations.invitedByUserId,
      to: r.users.id,
      alias: "invitation_inviter",
    }),
  },
  academicYears: {
    periods: r.many.academicPeriods({
      from: r.academicYears.id,
      to: r.academicPeriods.academicYearId,
    }),
    classGroups: r.many.classGroups({
      from: r.academicYears.id,
      to: r.classGroups.academicYearId,
    }),
  },
  academicPeriods: {
    academicYear: r.one.academicYears({
      from: r.academicPeriods.academicYearId,
      to: r.academicYears.id,
    }),
  },
  educationLevels: {
    classGroups: r.many.classGroups({
      from: r.educationLevels.id,
      to: r.classGroups.levelId,
    }),
  },
  programmes: {
    classGroups: r.many.classGroups({
      from: r.programmes.id,
      to: r.classGroups.programmeId,
    }),
  },
  classGroups: {
    academicYear: r.one.academicYears({
      from: r.classGroups.academicYearId,
      to: r.academicYears.id,
    }),
    level: r.one.educationLevels({
      from: r.classGroups.levelId,
      to: r.educationLevels.id,
    }),
    programme: r.one.programmes({
      from: r.classGroups.programmeId,
      to: r.programmes.id,
    }),
    teachers: r.many.classTeachers({
      from: r.classGroups.id,
      to: r.classTeachers.classGroupId,
    }),
    subjectTeachers: r.many.subjectTeachers({
      from: r.classGroups.id,
      to: r.subjectTeachers.classGroupId,
    }),
    enrolments: r.many.enrolments({
      from: r.classGroups.id,
      to: r.enrolments.classGroupId,
    }),
  },
  classTeachers: {
    classGroup: r.one.classGroups({
      from: r.classTeachers.classGroupId,
      to: r.classGroups.id,
    }),
  },
  subjectTeachers: {
    classGroup: r.one.classGroups({
      from: r.subjectTeachers.classGroupId,
      to: r.classGroups.id,
    }),
  },
  teachers: {
    subjects: r.many.teacherSubjects({
      from: r.teachers.id,
      to: r.teacherSubjects.teacherId,
    }),
  },
  houses: {
    learners: r.many.learners({
      from: r.houses.id,
      to: r.learners.houseId,
    }),
  },
  learners: {
    house: r.one.houses({
      from: r.learners.houseId,
      to: r.houses.id,
    }),
    guardianLinks: r.many.learnerGuardians({
      from: r.learners.id,
      to: r.learnerGuardians.learnerId,
    }),
    enrolments: r.many.enrolments({
      from: r.learners.id,
      to: r.enrolments.learnerId,
    }),
  },
  guardians: {
    learnerLinks: r.many.learnerGuardians({
      from: r.guardians.id,
      to: r.learnerGuardians.guardianId,
    }),
  },
  learnerGuardians: {
    learner: r.one.learners({
      from: r.learnerGuardians.learnerId,
      to: r.learners.id,
      optional: false,
    }),
    guardian: r.one.guardians({
      from: r.learnerGuardians.guardianId,
      to: r.guardians.id,
      optional: false,
    }),
  },
  intakes: {
    levels: r.many.intakeLevels({
      from: r.intakes.id,
      to: r.intakeLevels.intakeId,
    }),
    academicYear: r.one.academicYears({
      from: r.intakes.academicYearId,
      to: r.academicYears.id,
      optional: false,
    }),
  },
  intakeLevels: {
    level: r.one.educationLevels({
      from: r.intakeLevels.levelId,
      to: r.educationLevels.id,
      optional: false,
    }),
  },
  applications: {
    intake: r.one.intakes({
      from: r.applications.intakeId,
      to: r.intakes.id,
      optional: false,
    }),
    level: r.one.educationLevels({
      from: r.applications.levelId,
      to: r.educationLevels.id,
      optional: false,
    }),
    events: r.many.applicationEvents({
      from: r.applications.id,
      to: r.applicationEvents.applicationId,
    }),
  },
  feeStructures: {
    lines: r.many.feeLines({
      from: r.feeStructures.id,
      to: r.feeLines.feeStructureId,
    }),
    levels: r.many.feeStructureLevels({
      from: r.feeStructures.id,
      to: r.feeStructureLevels.feeStructureId,
    }),
    period: r.one.academicPeriods({
      from: r.feeStructures.academicPeriodId,
      to: r.academicPeriods.id,
    }),
  },
  invoices: {
    learner: r.one.learners({
      from: r.invoices.learnerId,
      to: r.learners.id,
      optional: false,
    }),
    lines: r.many.invoiceLines({
      from: r.invoices.id,
      to: r.invoiceLines.invoiceId,
    }),
  },
  payments: {
    learner: r.one.learners({
      from: r.payments.learnerId,
      to: r.learners.id,
      optional: false,
    }),
    allocations: r.many.paymentAllocations({
      from: r.payments.id,
      to: r.paymentAllocations.paymentId,
    }),
  },
  paymentAllocations: {
    invoice: r.one.invoices({
      from: r.paymentAllocations.invoiceId,
      to: r.invoices.id,
      optional: false,
    }),
  },
  enrolments: {
    learner: r.one.learners({
      from: r.enrolments.learnerId,
      to: r.learners.id,
      optional: false,
    }),
    academicYear: r.one.academicYears({
      from: r.enrolments.academicYearId,
      to: r.academicYears.id,
      optional: false,
    }),
    classGroup: r.one.classGroups({
      from: r.enrolments.classGroupId,
      to: r.classGroups.id,
      optional: false,
    }),
    level: r.one.educationLevels({
      from: r.enrolments.educationLevelId,
      to: r.educationLevels.id,
    }),
    programme: r.one.programmes({
      from: r.enrolments.programmeId,
      to: r.programmes.id,
    }),
  },
  tenantDomains: {
    tenant: r.one.tenants({
      from: r.tenantDomains.tenantId,
      to: r.tenants.id,
    }),
  },
  users: {
    memberships: r.many.memberships({
      from: r.users.id,
      to: r.memberships.userId,
    }),
    sessions: r.many.sessions({
      from: r.users.id,
      to: r.sessions.userId,
    }),
    authTokens: r.many.authTokens({
      from: r.users.id,
      to: r.authTokens.userId,
    }),
  },
  operatorSessions: {
    operator: r.one.operators({
      from: r.operatorSessions.operatorId,
      to: r.operators.id,
      optional: false,
    }),
  },
  memberships: {
    tenant: r.one.tenants({
      from: r.memberships.tenantId,
      to: r.tenants.id,
    }),
    user: r.one.users({
      from: r.memberships.userId,
      to: r.users.id,
    }),
    /** The tenant's own permissions for the member's built-in role, when it changed them. */
    roleOverride: r.one.roles({
      from: [r.memberships.tenantId, r.memberships.role],
      to: [r.roles.tenantId, r.roles.systemRole],
    }),
    roleAssignments: r.many.roleAssignments({
      from: [r.memberships.tenantId, r.memberships.userId],
      to: [r.roleAssignments.tenantId, r.roleAssignments.userId],
    }),
  },
  roleAssignments: {
    role: r.one.roles({
      from: r.roleAssignments.roleId,
      to: r.roles.id,
    }),
  },
  devices: {
    user: r.one.users({
      from: r.devices.userId,
      to: r.users.id,
      optional: false,
    }),
  },
  refusedChanges: {
    user: r.one.users({
      from: r.refusedChanges.userId,
      to: r.users.id,
      optional: false,
    }),
  },
  sessions: {
    tenant: r.one.tenants({
      from: r.sessions.tenantId,
      to: r.tenants.id,
    }),
    user: r.one.users({
      from: r.sessions.userId,
      to: r.users.id,
    }),
  },
  authTokens: {
    tenant: r.one.tenants({
      from: r.authTokens.tenantId,
      to: r.tenants.id,
    }),
    user: r.one.users({
      from: r.authTokens.userId,
      to: r.users.id,
    }),
  },
  mailSettings: {
    tenant: r.one.tenants({
      from: r.mailSettings.tenantId,
      to: r.tenants.id,
    }),
  },
  registers: {
    classGroup: r.one.classGroups({
      from: r.registers.classGroupId,
      to: r.classGroups.id,
      optional: false,
    }),
    academicPeriod: r.one.academicPeriods({
      from: r.registers.academicPeriodId,
      to: r.academicPeriods.id,
    }),
    records: r.many.attendanceRecords({
      from: r.registers.id,
      to: r.attendanceRecords.registerId,
    }),
  },
  attendanceRecords: {
    register: r.one.registers({
      from: r.attendanceRecords.registerId,
      to: r.registers.id,
      optional: false,
    }),
    learner: r.one.learners({
      from: r.attendanceRecords.learnerId,
      to: r.learners.id,
      optional: false,
    }),
    corrections: r.many.attendanceCorrections({
      from: r.attendanceRecords.id,
      to: r.attendanceCorrections.recordId,
    }),
  },
  attendanceCorrections: {
    record: r.one.attendanceRecords({
      from: r.attendanceCorrections.recordId,
      to: r.attendanceRecords.id,
      optional: false,
    }),
  },
  gradingSchemes: {
    bands: r.many.gradeBands({
      from: r.gradingSchemes.id,
      to: r.gradeBands.schemeId,
    }),
  },
  gradeBands: {
    scheme: r.one.gradingSchemes({
      from: r.gradeBands.schemeId,
      to: r.gradingSchemes.id,
      optional: false,
    }),
  },
  levelGradingSchemes: {
    scheme: r.one.gradingSchemes({
      from: r.levelGradingSchemes.schemeId,
      to: r.gradingSchemes.id,
      optional: false,
    }),
  },
  assessments: {
    classGroup: r.one.classGroups({
      from: r.assessments.classGroupId,
      to: r.classGroups.id,
      optional: false,
    }),
    course: r.one.courses({
      from: r.assessments.courseId,
      to: r.courses.id,
      optional: false,
    }),
    period: r.one.academicPeriods({
      from: r.assessments.academicPeriodId,
      to: r.academicPeriods.id,
      optional: false,
    }),
    component: r.one.assessmentComponents({
      from: r.assessments.componentId,
      to: r.assessmentComponents.id,
      optional: false,
    }),
    marks: r.many.assessmentMarks({
      from: r.assessments.id,
      to: r.assessmentMarks.assessmentId,
    }),
  },
  assessmentMarks: {
    assessment: r.one.assessments({
      from: r.assessmentMarks.assessmentId,
      to: r.assessments.id,
      optional: false,
    }),
    learner: r.one.learners({
      from: r.assessmentMarks.learnerId,
      to: r.learners.id,
      optional: false,
    }),
    corrections: r.many.assessmentMarkCorrections({
      from: r.assessmentMarks.id,
      to: r.assessmentMarkCorrections.markId,
    }),
  },
  assessmentMarkCorrections: {
    mark: r.one.assessmentMarks({
      from: r.assessmentMarkCorrections.markId,
      to: r.assessmentMarks.id,
      optional: false,
    }),
  },
  resultPublications: {
    classGroup: r.one.classGroups({
      from: r.resultPublications.classGroupId,
      to: r.classGroups.id,
      optional: false,
    }),
    period: r.one.academicPeriods({
      from: r.resultPublications.academicPeriodId,
      to: r.academicPeriods.id,
      optional: false,
    }),
    scheme: r.one.gradingSchemes({
      from: r.resultPublications.schemeId,
      to: r.gradingSchemes.id,
    }),
    results: r.many.subjectResults({
      from: r.resultPublications.id,
      to: r.subjectResults.publicationId,
    }),
  },
  subjectResults: {
    publication: r.one.resultPublications({
      from: r.subjectResults.publicationId,
      to: r.resultPublications.id,
      optional: false,
    }),
    course: r.one.courses({
      from: r.subjectResults.courseId,
      to: r.courses.id,
      optional: false,
    }),
  },
  timetableEntries: {
    slot: r.one.timeSlots({
      from: r.timetableEntries.slotId,
      to: r.timeSlots.id,
      optional: false,
    }),
    period: r.one.academicPeriods({
      from: r.timetableEntries.academicPeriodId,
      to: r.academicPeriods.id,
      optional: false,
    }),
    classGroup: r.one.classGroups({
      from: r.timetableEntries.classGroupId,
      to: r.classGroups.id,
      optional: false,
    }),
  },
  announcements: {
    level: r.one.educationLevels({
      from: r.announcements.levelId,
      to: r.educationLevels.id,
    }),
    classGroup: r.one.classGroups({
      from: r.announcements.classGroupId,
      to: r.classGroups.id,
    }),
  },
  absenceRequests: {
    learner: r.one.learners({
      from: r.absenceRequests.learnerId,
      to: r.learners.id,
      optional: false,
    }),
  },
  activities: {
    classGroup: r.one.classGroups({
      from: r.activities.classGroupId,
      to: r.classGroups.id,
    }),
  },
  positions: {
    holders: r.many.positionHolders({
      from: r.positions.id,
      to: r.positionHolders.positionId,
    }),
  },
  positionHolders: {
    user: r.one.users({
      from: r.positionHolders.userId,
      to: r.users.id,
      optional: false,
    }),
  },
  requestTypes: {
    steps: r.many.requestTypeSteps({
      from: r.requestTypes.id,
      to: r.requestTypeSteps.typeId,
    }),
  },
  requestTypeSteps: {
    role: r.one.roles({
      from: r.requestTypeSteps.roleId,
      to: r.roles.id,
    }),
    user: r.one.users({
      from: r.requestTypeSteps.userId,
      to: r.users.id,
    }),
    position: r.one.positions({
      from: r.requestTypeSteps.positionId,
      to: r.positions.id,
    }),
  },
  requests: {
    requester: r.one.users({
      from: r.requests.requesterUserId,
      to: r.users.id,
      optional: false,
    }),
    steps: r.many.requestSteps({
      from: r.requests.id,
      to: r.requestSteps.requestId,
    }),
  },
  standIns: {
    standIn: r.one.users({
      from: r.standIns.standInUserId,
      to: r.users.id,
      optional: false,
    }),
  },
}));
