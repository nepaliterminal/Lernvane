import { validExam } from "./max/mock-exams/exam.ts";
import { invalidBackupSection as invalidStudySection } from "./backup-schema.js";

export function invalidBackupSection(workspace: Record<string, unknown>) {
  if (workspace.mockExam !== undefined && !validExam(workspace.mockExam))
    return "mockExam";
  return invalidStudySection(workspace);
}
